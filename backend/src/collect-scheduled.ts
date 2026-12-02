import type { Context } from 'aws-lambda';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { docClient, getItem } from './lib/dynamodb.js';
import { hasRecentItems, safeCandidate } from './lib/feed-candidate.js';
import { fetchFeed } from './lib/feed-discovery.js';
import { saveFeedToCatalog } from './lib/feed-catalog.js';
import { extractTopics } from './lib/feed-parser.js';
import { normalizeURL } from './lib/ssrf.js';

const table = process.env.DYNAMODB_TABLE || 'rsspresso-prd';
const key = { PK: 'COLLECTOR#directory', SK: 'STATE' };

export async function collectScheduled(context: Context) {
  const owner = randomUUID();
  const now = Date.now();
  let state;
  try {
    state = await docClient.send(new UpdateCommand({
      TableName: table, Key: key,
      UpdateExpression: 'SET lockOwner = :owner, lockedUntil = :until',
      ConditionExpression: 'attribute_not_exists(lockedUntil) OR lockedUntil < :now',
      ExpressionAttributeValues: { ':owner': owner, ':now': now, ':until': now + 360_000 },
      ReturnValues: 'ALL_NEW',
    }));
  } catch (error: any) {
    if (error.name === 'ConditionalCheckFailedException') return { skipped: 'already running' };
    throw error;
  }

  let checked = 0;
  let added = 0;
  try {
    const path = join(process.env.LAMBDA_TASK_ROOT || process.cwd(), 'data', 'feed-candidates.txt');
    const candidates = (await readFile(path, 'utf8')).split(/\r?\n/).filter(safeCandidate);
    if (!candidates.length) throw new Error('Feed candidate list is empty');
    // The initial batch already examined the first 1,397 candidates.
    let offset = Number(state.Attributes?.offset ?? 1397) % candidates.length;
    while (checked < 100 && context.getRemainingTimeInMillis() > 30_000) {
      const url = candidates[offset];
      const hash = createHash('sha256').update(normalizeURL(url)).digest('hex');
      if (!(await getItem(`URL#${hash}`, 'FEED'))) {
        const feed = await fetchFeed(url).catch(() => null);
        if (feed && hasRecentItems(feed)) {
          const result = await saveFeedToCatalog(url, feed, extractTopics(feed));
          if (!result.existing) added++;
        }
      }
      checked++;
      offset = (offset + 1) % candidates.length;
      await docClient.send(new UpdateCommand({
        TableName: table, Key: key,
        UpdateExpression: 'SET #offset = :offset',
        ConditionExpression: 'lockOwner = :owner',
        ExpressionAttributeNames: { '#offset': 'offset' },
        ExpressionAttributeValues: { ':offset': offset, ':owner': owner },
      }));
    }
    return { checked, added, nextOffset: offset };
  } finally {
    await docClient.send(new UpdateCommand({
      TableName: table, Key: key,
      UpdateExpression: 'REMOVE lockOwner, lockedUntil',
      ConditionExpression: 'lockOwner = :owner',
      ExpressionAttributeValues: { ':owner': owner },
    }));
  }
}
