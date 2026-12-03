import { CognitoJwtVerifier } from 'aws-jwt-verify';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { headerValue, HttpError } from './http.js';

const userPoolId = process.env.COGNITO_USER_POOL_ID || '';
const clientId = process.env.COGNITO_CLIENT_ID || '';

const verifier = userPoolId && clientId
  ? CognitoJwtVerifier.create({ userPoolId, clientId, tokenUse: 'access' })
  : null;

export function publicCognitoConfig() {
  const enabled = Boolean(verifier && process.env.COGNITO_BROKER_ENABLED === 'true');
  return {
    enabled,
    region: process.env.AWS_REGION || 'ap-northeast-1',
    userPoolId: enabled ? userPoolId : '',
  };
}

export async function requireCognitoUser(event: APIGatewayProxyEventV2): Promise<string> {
  if (!verifier || process.env.COGNITO_BROKER_ENABLED !== 'true') throw new HttpError('Sign-in is not configured', 503);

  const authorization = headerValue(event.headers, 'authorization') || '';
  const match = authorization.match(/^Bearer\s+([^\s]+)$/i);
  if (!match || match[1].length > 8192) throw new HttpError('Sign-in required', 401);

  try {
    const payload = await verifier.verify(match[1]);
    if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('Invalid subject');
    return payload.sub;
  } catch {
    throw new HttpError('Sign-in required', 401);
  }
}
