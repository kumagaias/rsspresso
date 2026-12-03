import { handleLoginChallenge, type ChallengeEvent } from './lib/login-challenge.js';

/** Cognito invokes one custom-challenge function for the pool's confidential client. */
export async function handler(event: ChallengeEvent & { userPoolId?: string; callerContext?: { clientId?: string } }): Promise<ChallengeEvent> {
  if (!event.userPoolId || !event.callerContext?.clientId) throw new Error('Missing Cognito context');
  process.env.COGNITO_USER_POOL_ID = event.userPoolId;
  process.env.COGNITO_CLIENT_ID = event.callerContext.clientId;
  return handleLoginChallenge(event);
}
