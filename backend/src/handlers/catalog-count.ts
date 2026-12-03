import { BatchGetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { docClient } from '../lib/dynamodb.js';

const table = process.env.DYNAMODB_TABLE || 'rsspresso-prd';
const cache = new Map<string, { count: number; expires: number }>();

/** Count distinct canonical records, using a short cache to bound repeated reads. */
export async function countCatalog(topic: string | undefined, lang: string | undefined, status: 'active' | 'inactive' | 'all') {
  const search = topic?.trim() || '';
  const key = JSON.stringify([search, lang || '', status]);
  const stored = cache.get(key);
  if (stored && stored.expires > Date.now()) return stored.count;
  const partitions = search
    ? [...new Set([search.toLocaleLowerCase(), search])].map(value => `TOPIC#${value}`)
    : (status === 'active' ? ['healthy', 'revived'] : status === 'inactive' ? ['stale', 'failing', 'dead'] : ['healthy', 'revived', 'stale', 'failing', 'dead']).map(value => `STATUS#${value}`);
  const ids = new Set<string>();
  for (const partition of partitions) {
    let cursor: Record<string, unknown> | undefined;
    do {
      const result = await docClient.send(new QueryCommand({
        TableName: table, IndexName: search ? 'GSI2-TopicIndex' : 'GSI3-StatusIndex',
        KeyConditionExpression: search ? 'TopicPK = :value' : 'StatusPK = :value',
        ExpressionAttributeValues: { ':value': partition }, ProjectionExpression: 'feedId', ExclusiveStartKey: cursor,
      }));
      for (const item of result.Items || []) if (typeof item.feedId === 'string') ids.add(item.feedId);
      cursor = result.LastEvaluatedKey;
    } while (cursor);
  }
  const allIds = [...ids];
  let count = 0;
  for (let i = 0; i < allIds.length; i += 100) {
    let keys = allIds.slice(i, i + 100).map(id => ({ PK: `FEED#${id}`, SK: 'META' }));
    let attempts = 0;
    while (keys.length && attempts++ < 5) {
      const result = await docClient.send(new BatchGetCommand({ RequestItems: { [table]: { Keys: keys } } }));
      for (const feed of result.Responses?.[table] || []) {
        if (feed.flags?.includes('reported') || (lang && feed.lang !== lang)) continue;
        const active = ['healthy', 'revived'].includes(feed.status);
        if (status === 'all' || (status === 'active') === active) count++;
      }
      keys = (result.UnprocessedKeys?.[table]?.Keys || []) as typeof keys;
    }
    if (keys.length) throw new Error('Catalog count temporarily unavailable');
  }
  if (cache.size >= 100) cache.clear();
  cache.set(key, { count, expires: Date.now() + 300_000 });
  return count;
}
