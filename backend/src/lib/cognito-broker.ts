import { createHmac, hkdfSync } from 'node:crypto';
import { GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { docClient } from './dynamodb.js';
import { decryptUserToken, encryptUserToken } from './token-vault.js';
import { checkLoginProof } from './login-proof-store.js';
import {
  CognitoIdentityProviderClient, ConfirmSignUpCommand, DescribeUserPoolClientCommand,
  InitiateAuthCommand, ResendConfirmationCodeCommand, RespondToAuthChallengeCommand, SignUpCommand,
} from '@aws-sdk/client-cognito-identity-provider';

const region = process.env.AWS_REGION || 'ap-northeast-1';
const client = new CognitoIdentityProviderClient({ region, maxAttempts: 1 });
let cachedSecret: string | undefined;
let cachedSecretContext = '';

export function canonicalCognitoEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (domain.toLowerCase() !== 'gmail.com') return email;
  return `${local.toLowerCase().split('+')[0].replace(/\./g, '')}@gmail.com`;
}

function config() {
  const pool = process.env.COGNITO_USER_POOL_ID || '';
  const clientId = process.env.COGNITO_CLIENT_ID || '';
  if (!pool || !clientId) throw new Error('Cognito is not configured');
  return { pool, clientId };
}

async function secret(): Promise<string> {
  const { pool, clientId } = config();
  const expectedClientName = process.env.COGNITO_EXPECTED_CLIENT_NAME || '';
  const context = JSON.stringify([pool, clientId, expectedClientName]);
  if (cachedSecret && cachedSecretContext === context) return cachedSecret;
  const result = await client.send(new DescribeUserPoolClientCommand({ UserPoolId: pool, ClientId: clientId }), { abortSignal: AbortSignal.timeout(1500) });
  if (expectedClientName && result.UserPoolClient?.ClientName !== expectedClientName) throw new Error('Unexpected Cognito client');
  const value = result.UserPoolClient?.ClientSecret;
  if (!value) throw new Error('Confidential Cognito client is not configured');
  cachedSecret = value;
  cachedSecretContext = context;
  return value;
}

async function secretHash(username: string): Promise<string> {
  const { clientId } = config();
  return createHmac('sha256', await secret()).update(username + clientId).digest('base64');
}

/** A domain-separated key stays stable while the confidential client is unchanged. */
export async function tokenEncryptionKey(): Promise<string> {
  const { pool, clientId } = config();
  return Buffer.from(hkdfSync('sha256', Buffer.from(await secret()), Buffer.from(pool), Buffer.from(`rsspresso-token-v1:${clientId}`), 32)).toString('base64url');
}

/** Login proofs and ephemeral sessions have keys separate from persisted API tokens. */
async function loginKey(purpose: 'proof' | 'session'): Promise<string> {
  const { pool, clientId } = config();
  return Buffer.from(hkdfSync('sha256', Buffer.from(await secret()), Buffer.from(pool), Buffer.from(`rsspresso-login-${purpose}-v1:${clientId}`), 32)).toString('base64url');
}

export function loginProofKey(): Promise<string> { return loginKey('proof'); }
function loginSessionKey(): Promise<string> { return loginKey('session'); }

export async function signUpWithEmail(email: string): Promise<void> {
  const { clientId } = config();
  try {
    await client.send(new SignUpCommand({ ClientId: clientId, Username: email, SecretHash: await secretHash(email), UserAttributes: [{ Name: 'email', Value: email }] }), { abortSignal: AbortSignal.timeout(8000) });
  } catch (error) {
    if ((error as { name?: string }).name !== 'UsernameExistsException') throw error;
    // Do not disclose whether an address is already registered. A pending
    // registration may receive another code; confirmed users can sign in.
    await resendEmailSignUp(email).catch(() => undefined);
  }
}

export async function confirmEmailSignUp(email: string, code: string): Promise<void> {
  const { clientId } = config();
  await client.send(new ConfirmSignUpCommand({ ClientId: clientId, Username: email, ConfirmationCode: code, SecretHash: await secretHash(email) }), { abortSignal: AbortSignal.timeout(8000) });
}

export async function resendEmailSignUp(email: string): Promise<void> {
  const { clientId } = config();
  await client.send(new ResendConfirmationCodeCommand({ ClientId: clientId, Username: email, SecretHash: await secretHash(email) }), { abortSignal: AbortSignal.timeout(8000) });
}

export async function startEmailSignIn(email: string): Promise<string> {
  const { clientId } = config();
  const result = await client.send(new InitiateAuthCommand({ ClientId: clientId, AuthFlow: 'USER_AUTH', AuthParameters: { USERNAME: email, PREFERRED_CHALLENGE: 'EMAIL_OTP', SECRET_HASH: await secretHash(email) } }), { abortSignal: AbortSignal.timeout(8000) });
  if (result.ChallengeName !== 'EMAIL_OTP' || !result.Session) throw new Error('Unexpected authentication challenge');
  return result.Session;
}

export async function verifyEmailSignIn(email: string, code: string, session: string): Promise<{ accessToken: string; expiresIn: number }> {
  const { clientId } = config();
  const result = await client.send(new RespondToAuthChallengeCommand({ ClientId: clientId, ChallengeName: 'EMAIL_OTP', Session: session, ChallengeResponses: { USERNAME: email, EMAIL_OTP_CODE: code, SECRET_HASH: await secretHash(email) } }), { abortSignal: AbortSignal.timeout(8000) });
  const auth = result.AuthenticationResult;
  if (!auth?.AccessToken || !auth.ExpiresIn) throw new Error('Authentication incomplete');
  return { accessToken: auth.AccessToken, expiresIn: auth.ExpiresIn };
}

const loginTable = process.env.DYNAMODB_TABLE || 'rsspresso-prd';
export class InvalidLoginProofError extends Error {
  constructor() { super('Invalid or expired sign-in proof'); this.name = 'InvalidLoginProofError'; }
}
export class LoginChallengePendingError extends Error {
  constructor() { super('Sign-in challenge is not ready'); this.name = 'LoginChallengePendingError'; }
}

/** Store the Cognito session server-side so an email link can be opened on another device. */
export async function startCustomEmailSignIn(email: string): Promise<string> {
  const { clientId } = config();
  const result = await client.send(new InitiateAuthCommand({ ClientId: clientId, AuthFlow: 'CUSTOM_AUTH', AuthParameters: { USERNAME: email, CHALLENGE_NAME: 'CUSTOM_CHALLENGE', SECRET_HASH: await secretHash(email) } }), { abortSignal: AbortSignal.timeout(15000) });
  const id = result.ChallengeParameters?.challengeId;
  if (result.ChallengeName !== 'CUSTOM_CHALLENGE' || !result.Session || !id || !/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Unexpected custom authentication challenge');
  const encrypted = encryptUserToken(JSON.stringify({ email, session: result.Session }), `login-session:${id}`, await loginSessionKey());
  await docClient.send(new UpdateCommand({
    TableName: loginTable, Key: { PK: `LOGIN#${id}`, SK: 'CHALLENGE' },
    UpdateExpression: 'SET encryptedSession = :session',
    ConditionExpression: 'attribute_exists(PK) AND expiresAt > :now AND attribute_not_exists(consumedAt) AND attribute_not_exists(encryptedSession)',
    ExpressionAttributeValues: { ':session': encrypted, ':now': Date.now() },
  }));
  return id;
}

/** Cognito calls the verifier, which atomically consumes either the code or link. */
export async function completeCustomEmailSignIn(id: string, kind: 'code' | 'link', proof: string): Promise<{ accessToken: string; expiresIn: number }> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new InvalidLoginProofError();
  const result = await docClient.send(new GetCommand({ TableName: loginTable, Key: { PK: `LOGIN#${id}`, SK: 'CHALLENGE' }, ConsistentRead: true }));
  const record = result.Item;
  if (!record || typeof record.expiresAt !== 'number' || record.expiresAt <= Date.now() || record.consumedAt) throw new InvalidLoginProofError();
  if (typeof record.encryptedSession !== 'string') throw new LoginChallengePendingError();
  if (!await checkLoginProof(id, proof, kind, await loginProofKey())) throw new InvalidLoginProofError();
  const context = JSON.parse(decryptUserToken(record.encryptedSession, `login-session:${id}`, await loginSessionKey())) as { email?: unknown; session?: unknown };
  if (typeof context.email !== 'string' || typeof context.session !== 'string') throw new Error('Invalid authentication session');
  const { clientId } = config();
  const response = await client.send(new RespondToAuthChallengeCommand({ ClientId: clientId, ChallengeName: 'CUSTOM_CHALLENGE', Session: context.session, ChallengeResponses: { USERNAME: context.email, ANSWER: `${kind}:${proof}`, SECRET_HASH: await secretHash(context.email) } }), { abortSignal: AbortSignal.timeout(15000) });
  const auth = response.AuthenticationResult;
  if (!auth?.AccessToken || !auth.ExpiresIn) throw new Error('Authentication incomplete');
  return { accessToken: auth.AccessToken, expiresIn: auth.ExpiresIn };
}
