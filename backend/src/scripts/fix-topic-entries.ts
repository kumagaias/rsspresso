/**
 * Fix topic entries: add missing url, lang, status, lastItemAt fields
 */

import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand, UpdateCommand, GetCommand } from '@aws-sdk/lib-dynamodb';

const dynamodb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: 'ap-northeast-1' }));
const TABLE_NAME = 'rsspresso-prd';

async function fixTopicEntries() {
  console.log('🔧 Fixing topic entries...');
  
  const topics = ['rust', 'python', 'go', 'javascript', 'web', 'ai', 'ml', 'security', 'design', 'aws', 'cloud'];
  
  let totalFixed = 0;
  
  for (const topic of topics) {
    console.log(`\n📦 Processing topic: ${topic}`);
    
    // Query all feeds for this topic
    const result = await dynamodb.send(new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: {
        ':pk': `TOPIC#${topic}`,
      },
    }));
    
    const items = result.Items || [];
    console.log(`  Found ${items.length} feeds`);
    
    for (const item of items) {
      const feedId = item.feedId;
      
      // Get feed metadata
      const feedMeta = await dynamodb.send(new GetCommand({
        TableName: TABLE_NAME,
        Key: {
          PK: `FEED#${feedId}`,
          SK: 'META',
        },
      }));
      
      if (!feedMeta.Item) {
        console.log(`  ⚠️  Feed metadata not found for ${feedId}`);
        continue;
      }
      
      const meta = feedMeta.Item;
      
      // Update topic entry with missing fields
      await dynamodb.send(new UpdateCommand({
        TableName: TABLE_NAME,
        Key: {
          PK: `TOPIC#${topic}`,
          SK: item.SK,
        },
        UpdateExpression: 'SET #url = :url, #lang = :lang, #status = :status, lastItemAt = :lastItemAt',
        ExpressionAttributeNames: {
          '#url': 'url',
          '#lang': 'lang',
          '#status': 'status',
        },
        ExpressionAttributeValues: {
          ':url': meta.url,
          ':lang': meta.lang || 'en',
          ':status': meta.status || 'healthy',
          ':lastItemAt': meta.lastItemAt || Date.now(),
        },
      }));
      
      totalFixed++;
      console.log(`  ✅ Fixed: ${meta.title}`);
    }
  }
  
  console.log(`\n✅ Total fixed: ${totalFixed} topic entries`);
}

fixTopicEntries().catch(console.error);
