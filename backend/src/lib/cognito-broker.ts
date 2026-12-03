import { createHmac, hkdfSync } from 'node:crypto';
import {
  CognitoIdentityProviderClient, ConfirmSignUpCommand, DescribeUserPoolClientCommand,
  InitiateAuthCommand, ResendConfirmationCodeCommand, RespondToAuthChallengeCommand, SignUpCommand,
} from '@aws-sdk/client-cognito-identity-provider';

const region = process.env.AWS_REGION || 'ap-northeast-1';
const client = new CognitoIdentityProviderClient({ region, maxAttempts: 1 });
let cachedSecret: string | undefined;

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
  if (cachedSecret) return cachedSecret;
  const { pool, clientId } = config();
  const result = await client.send(new DescribeUserPoolClientCommand({ UserPoolId: pool, ClientId: clientId }), { abortSignal: AbortSignal.timeout(5000) });
  const value = result.UserPoolClient?.ClientSecret;
  if (!value) throw new Error('Confidential Cognito client is not configured');
  cachedSecret = value;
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
