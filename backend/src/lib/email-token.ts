import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { GetCommand, PutCommand, TransactWriteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { docClient } from './dynamodb.js';
import { hashApiKey, verifyApiKey } from './auth.js';
import { verificationEmail, type EmailLanguage } from './email-token-messages.js';

const table = process.env.DYNAMODB_TABLE || 'rsspresso-prd';
const sender = 'rsspresso <noreply@rsspresso.kumagaias.com>';
export const ses = new SESv2Client({ region: process.env.AWS_REGION || 'ap-northeast-1', maxAttempts: 1 });

export class InvalidEmailCodeError extends Error {
  constructor() { super('Invalid or expired verification code'); this.name = 'InvalidEmailCodeError'; }
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim();
  if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(email)) return null;
  const [local, domain] = email.split('@');
  if (local.length > 64 || domain.length > 253 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return null;
  if (domain.toLowerCase() === 'gmail.com' && !local.split('+')[0].replace(/\./g, '')) return null;
  return `${local}@${domain.toLowerCase()}`;
}

export function emailIdentity(email: string): string {
  const [local, domain] = email.split('@');
  const canonical = domain === 'gmail.com'
    ? `${local.toLowerCase().split('+')[0].replace(/\./g, '')}@gmail.com`
    : email;
  return createHash('sha256').update(canonical).digest('hex');
}

export function emailRateIdentity(email: string): string {
  return emailIdentity(email.toLowerCase());
}

async function sendEmail(email: string, content: { subject: string; body: string }): Promise<void> {
  await ses.send(new SendEmailCommand({
    FromEmailAddress: sender,
    Destination: { ToAddresses: [email] },
    Content: { Simple: { Subject: { Data: content.subject, Charset: 'UTF-8' }, Body: { Text: { Data: content.body, Charset: 'UTF-8' } } } },
  }), { abortSignal: AbortSignal.timeout(10_000) });
}

/** No account-existence information is returned until the address is verified. */
export async function sendVerificationCode(email: string, language: EmailLanguage): Promise<string> {
  const code = String(randomInt(0, 100_000_000)).padStart(8, '0');
  const now = Date.now();
  const challengeId = randomUUID();
  const identity = emailIdentity(email);
  const control = await docClient.send(new GetCommand({ TableName: table, Key: { PK: `EMAIL#${identity}`, SK: 'CONTROL' }, ConsistentRead: true }));
  const epoch = control.Item?.epoch ?? 0;
  if (!Number.isSafeInteger(epoch) || epoch < 0) throw new Error('Invalid email verification state');
  await docClient.send(new PutCommand({ TableName: table, ConditionExpression: 'attribute_not_exists(PK)', Item: {
    PK: `EMAIL#${identity}`, SK: `CHALLENGE#${challengeId}`, challengeId, epoch,
    codeHash: await hashApiKey(code), attempts: 0, expiresAt: now + 600_000,
    ttl: Math.floor((now + 600_000) / 1000),
  } }));
  await sendEmail(email, verificationEmail(language, code));
  return challengeId;
}

/** Verify ownership before issuing or explicitly rotating the one active key. */
export async function verifyEmailAndIssue(email: string, code: string, challengeId: string, replace: boolean) {
  const identity = emailIdentity(email);
  const challengeKey = { PK: `EMAIL#${identity}`, SK: `CHALLENGE#${challengeId}` };
  let challenge;
  try {
    const result = await docClient.send(new UpdateCommand({
      TableName: table, Key: challengeKey,
      UpdateExpression: 'ADD attempts :one',
      ConditionExpression: 'attribute_exists(PK) AND expiresAt > :now AND attempts < :max',
      ExpressionAttributeValues: { ':one': 1, ':now': Date.now(), ':max': 5 }, ReturnValues: 'ALL_NEW',
    }));
    challenge = result.Attributes;
  } catch (error) {
    if ((error as { name?: string }).name === 'ConditionalCheckFailedException') throw new InvalidEmailCodeError();
    throw error;
  }
  if (!challenge || typeof challenge.codeHash !== 'string' || !(await verifyApiKey(code, challenge.codeHash))) throw new InvalidEmailCodeError();
  if (!Number.isSafeInteger(challenge.epoch) || challenge.epoch < 0) throw new InvalidEmailCodeError();

  const controlKey = { PK: `EMAIL#${identity}`, SK: 'CONTROL' };
  const control = (await docClient.send(new GetCommand({ TableName: table, Key: controlKey, ConsistentRead: true }))).Item;
  if ((control?.epoch ?? 0) !== challenge.epoch) throw new InvalidEmailCodeError();

  const userId = `email-${identity}`;
  const profileKey = { PK: `USER#${userId}`, SK: 'PROFILE' };
  const profile = (await docClient.send(new GetCommand({ TableName: table, Key: profileKey, ConsistentRead: true }))).Item;
  if (profile?.apiKeyId && !replace) return { alreadyIssued: true as const };

  const token = randomBytes(32).toString('base64url');
  const tokenId = createHash('sha256').update(token).digest('hex');
  const tokenHash = await hashApiKey(token);
  const now = Date.now();
  const writes: Array<Record<string, unknown>> = [
    { Delete: {
      TableName: table, Key: challengeKey,
      ConditionExpression: 'challengeId = :challenge AND expiresAt > :now AND attempts <= :max',
      ExpressionAttributeValues: { ':challenge': challenge.challengeId, ':now': now, ':max': 5 },
    } },
    { Update: {
      TableName: table, Key: controlKey,
      UpdateExpression: 'SET #epoch = :next',
      ConditionExpression: challenge.epoch === 0 ? 'attribute_not_exists(#epoch) OR #epoch = :epoch' : '#epoch = :epoch',
      ExpressionAttributeNames: { '#epoch': 'epoch' },
      ExpressionAttributeValues: { ':epoch': challenge.epoch, ':next': challenge.epoch + 1 },
    } },
    { Update: {
      TableName: table, Key: profileKey,
      UpdateExpression: 'SET apiKeyHash = :hash, apiKeyId = :id, apiKeyIssuedAt = :now, createdAt = if_not_exists(createdAt, :now), interests = if_not_exists(interests, :interests), dailyQuota = if_not_exists(dailyQuota, :quota)',
      ConditionExpression: profile?.apiKeyId ? 'apiKeyId = :previous' : 'attribute_not_exists(apiKeyId)',
      ExpressionAttributeValues: { ':hash': tokenHash, ':id': tokenId, ':now': now, ':interests': [], ':quota': { discover: 0, submit: 0, lastReset: now }, ...(profile?.apiKeyId ? { ':previous': profile.apiKeyId } : {}) },
    } },
    { Put: { TableName: table, Item: { PK: `APIKEY#${tokenId}`, SK: 'USER', userId, createdAt: now }, ConditionExpression: 'attribute_not_exists(PK)' } },
  ];
  if (profile?.apiKeyId) writes.push({ Delete: { TableName: table, Key: { PK: `APIKEY#${profile.apiKeyId}`, SK: 'USER' } } });
  try {
    await docClient.send(new TransactWriteCommand({ TransactItems: writes as never[] }));
  } catch (error) {
    if ((error as { name?: string }).name === 'TransactionCanceledException') throw new InvalidEmailCodeError();
    throw error;
  }

  // If the response is lost, the owner can verify their email again and rotate.
  return { alreadyIssued: false as const, token };
}
