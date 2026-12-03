import { randomUUID } from 'node:crypto';
import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { SendEmailCommand } from '@aws-sdk/client-sesv2';
import { loginProofKey } from './cognito-broker.js';
import { docClient } from './dynamodb.js';
import { ses } from './email-token.js';
import { digestLoginProof, newLoginProof } from './login-proof.js';
import { consumeLoginProof } from './login-proof-store.js';
import { loginEmail } from './login-email-messages.js';

type Result = { challengeName?: string; challengeResult?: boolean };
export interface ChallengeEvent {
  triggerSource: string;
  userName: string;
  request: {
    session?: Result[];
    userNotFound?: boolean;
    userAttributes?: { email?: string };
    privateChallengeParameters?: { challengeId?: string };
    challengeAnswer?: string;
  };
  response: Record<string, unknown>;
}

const table = process.env.DYNAMODB_TABLE || 'rsspresso-prd';
const origin = 'https://rsspresso.kumagaias.com';

export async function handleLoginChallenge(event: ChallengeEvent): Promise<ChallengeEvent> {
  if (event.triggerSource === 'DefineAuthChallenge_Authentication') {
    const previous = event.request.session || [];
    const last = previous[previous.length - 1];
    event.response = last?.challengeName === 'CUSTOM_CHALLENGE' && last.challengeResult === true
      ? { issueTokens: true, failAuthentication: false }
      : previous.length === 0
        ? { challengeName: 'CUSTOM_CHALLENGE', issueTokens: false, failAuthentication: false }
        : { issueTokens: false, failAuthentication: true };
  } else if (event.triggerSource === 'CreateAuthChallenge_Authentication') {
    const challengeId = randomUUID();
    const { code, token } = newLoginProof();
    const pepper = await loginProofKey();
    const expiresAt = Date.now() + 10 * 60_000;
    await docClient.send(new PutCommand({
      TableName: table, ConditionExpression: 'attribute_not_exists(PK)',
      Item: { PK: `LOGIN#${challengeId}`, SK: 'CHALLENGE', codeHash: digestLoginProof(pepper, challengeId, 'code', code), linkHash: digestLoginProof(pepper, challengeId, 'link', token), attempts: 0, expiresAt, ttl: Math.floor(expiresAt / 1000) },
    }), { abortSignal: AbortSignal.timeout(1000) });
    const email = event.request.userAttributes?.email;
    if (!event.request.userNotFound && email) {
      const url = `${origin}/account#login=${challengeId}.${token}`;
      const mail = loginEmail(code, url);
      await ses.send(new SendEmailCommand({
        FromEmailAddress: 'rsspresso <noreply@rsspresso.kumagaias.com>',
        Destination: { ToAddresses: [email] },
        Content: { Simple: { Subject: { Data: mail.subject, Charset: 'UTF-8' }, Body: { Text: { Data: mail.body, Charset: 'UTF-8' } } } },
      }), { abortSignal: AbortSignal.timeout(1500) });
    }
    event.response = { publicChallengeParameters: { challengeId }, privateChallengeParameters: { challengeId }, challengeMetadata: 'rsspresso-email-v1' };
  } else if (event.triggerSource === 'VerifyAuthChallengeResponse_Authentication') {
    const id = event.request.privateChallengeParameters?.challengeId || '';
    const answer = event.request.challengeAnswer || '';
    const kind = answer.startsWith('link:') ? 'link' : 'code';
    const proof = answer.startsWith(`${kind}:`) ? answer.slice(kind.length + 1) : '';
    event.response = { answerCorrect: !event.request.userNotFound && await consumeLoginProof(id, proof, kind, await loginProofKey()) };
  } else {
    throw new Error('Unsupported login trigger');
  }
  return event;
}
