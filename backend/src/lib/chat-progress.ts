import { createHash } from 'node:crypto';
import { getItem, putItem } from './dynamodb.js';

export type ChatStage = 'catalog' | 'interpret' | 'discover' | 'validate' | 'articles';
const stages: ChatStage[] = ['catalog', 'interpret', 'discover', 'validate', 'articles'];

export function validProgressId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
}

function key(id: string) {
  return `CHATPROGRESS#${createHash('sha256').update(id).digest('hex')}`;
}

export async function saveChatProgress(id: string, stage: ChatStage): Promise<void> {
  await putItem({ PK: key(id), SK: 'STATE', stage, ttl: Math.floor(Date.now() / 1000) + 300 });
}

export async function readChatProgress(id: string): Promise<ChatStage | null> {
  const item = await getItem(key(id), 'STATE', true);
  return item && Number(item.ttl) > Date.now() / 1000 && stages.includes(item.stage) ? item.stage : null;
}
