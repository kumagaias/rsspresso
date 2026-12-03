import { GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { docClient } from './dynamodb.js';
import { matchesLoginProof } from './login-proof.js';

const table = process.env.DYNAMODB_TABLE || 'rsspresso-prd';

/** Check proofs before submitting to Cognito so a typo does not end its session. */
export async function checkLoginProof(challengeId: string, proof: string, kind: 'code' | 'link', pepper: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(challengeId)) return false;
  const key = { PK: `LOGIN#${challengeId}`, SK: 'CHALLENGE' };
  let record: Record<string, unknown> | undefined;
  try {
    const result = await docClient.send(new UpdateCommand({
      TableName: table, Key: key,
      UpdateExpression: 'ADD attempts :one',
      ConditionExpression: 'attribute_exists(PK) AND expiresAt > :now AND attempts < :max AND attribute_not_exists(consumedAt)',
      ExpressionAttributeValues: { ':one': 1, ':now': Date.now(), ':max': 5 },
      ReturnValues: 'ALL_NEW',
    }), { abortSignal: AbortSignal.timeout(1000) });
    record = result.Attributes;
  } catch (error) {
    if ((error as { name?: string }).name === 'ConditionalCheckFailedException') return false;
    throw error;
  }
  const expected = kind === 'code' ? record?.codeHash : record?.linkHash;
  return typeof expected === 'string' && matchesLoginProof(pepper, challengeId, kind, proof, expected);
}

/** Cognito's verifier consumes the shared proof atomically after comparison. */
export async function consumeLoginProof(challengeId: string, proof: string, kind: 'code' | 'link', pepper: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(challengeId)) return false;
  const key = { PK: `LOGIN#${challengeId}`, SK: 'CHALLENGE' };
  const record = (await docClient.send(new GetCommand({ TableName: table, Key: key, ConsistentRead: true }), { abortSignal: AbortSignal.timeout(1000) })).Item;
  const expected = kind === 'code' ? record?.codeHash : record?.linkHash;
  if (!record || record.consumedAt || typeof record.expiresAt !== 'number' || record.expiresAt <= Date.now() || typeof record.attempts !== 'number' || record.attempts > 5 || typeof expected !== 'string' || !matchesLoginProof(pepper, challengeId, kind, proof, expected)) return false;
  try {
    await docClient.send(new UpdateCommand({
      TableName: table, Key: key,
      UpdateExpression: 'SET consumedAt = :now REMOVE encryptedSession, codeHash, linkHash',
      ConditionExpression: 'expiresAt > :now AND attribute_not_exists(consumedAt)',
      ExpressionAttributeValues: { ':now': Date.now() },
    }), { abortSignal: AbortSignal.timeout(1000) });
    return true;
  } catch (error) {
    if ((error as { name?: string }).name === 'ConditionalCheckFailedException') return false;
    throw error;
  }
}
