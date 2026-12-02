import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import { docClient, getItem } from '../lib/dynamodb.js';
import { HttpError } from '../lib/http.js';

interface Cursor { partition: number; key?: Record<string, unknown>; topic: string; lang: string; status: string }
const table = process.env.DYNAMODB_TABLE || 'rsspresso-prd';

export async function getCatalogPage(topic: string | undefined, lang: string | undefined, limit: number, offset?: string, status: 'active' | 'inactive' | 'all' = 'active') {
  const search = topic?.trim() || '';
  const language = lang || '';
  const partitions = search
    ? [...new Set([search.toLocaleLowerCase(), search])].map(value => `TOPIC#${value}`)
    : (status === 'active' ? ['healthy', 'revived'] : status === 'inactive' ? ['stale', 'failing', 'dead'] : ['healthy', 'revived', 'stale', 'failing', 'dead']).map(value => `STATUS#${value}`);
  let cursor: Cursor = { partition: 0, topic: search, lang: language, status };
  if (offset) {
    try {
      if (offset.length > 4096) throw new Error('too long');
      cursor = JSON.parse(Buffer.from(offset, 'base64url').toString('utf8'));
      if (!cursor || !Number.isInteger(cursor.partition) || cursor.partition < 0 || cursor.partition >= partitions.length
        || cursor.topic !== search || cursor.lang !== language || cursor.status !== status || (cursor.key && (typeof cursor.key !== 'object' || Array.isArray(cursor.key)))) throw new Error('invalid');
    } catch {
      throw new HttpError('Invalid catalog cursor', 400);
    }
  }
  const feeds: any[] = [];
  const seen = new Set<string>();
  let requests = 0;
  while (cursor.partition < partitions.length && feeds.length < limit && requests++ < 10) {
    const partition = partitions[cursor.partition];
    const result = await docClient.send(new QueryCommand({
      TableName: table,
      IndexName: search ? 'GSI2-TopicIndex' : 'GSI3-StatusIndex',
      KeyConditionExpression: search ? 'TopicPK = :value' : 'StatusPK = :value',
      ExpressionAttributeValues: { ':value': partition },
      Limit: limit - feeds.length,
      ExclusiveStartKey: cursor.key,
      ScanIndexForward: false,
    }));
    for (const item of result.Items || []) {
      if (typeof item.feedId !== 'string' || seen.has(item.feedId)) continue;
      const feed = await getItem(`FEED#${item.feedId}`, 'META');
      if (!feed || feed.flags?.includes('reported') || (lang && feed.lang !== lang)) continue;
      if (!search && `STATUS#${feed.status}` !== partition) continue;
      const active = ['healthy', 'revived'].includes(feed.status);
      if (status !== 'all' && (status === 'active') !== active) continue;
      seen.add(item.feedId);
      feeds.push({ id: feed.feedId, title: feed.title, url: feed.url, description: feed.description || '',
        topics: Array.isArray(feed.topics) ? feed.topics : [], lang: feed.lang || 'en',
        status: active ? 'active' : 'inactive', subscribers: feed.subscriberCount || 0, lastItemAt: feed.lastItemAt || 0 });
    }
    if (result.LastEvaluatedKey) cursor.key = result.LastEvaluatedKey;
    else { cursor.partition++; delete cursor.key; }
  }
  const nextOffset = cursor.partition < partitions.length ? Buffer.from(JSON.stringify(cursor)).toString('base64url') : undefined;
  return { items: feeds, total: feeds.length, nextOffset };
}
