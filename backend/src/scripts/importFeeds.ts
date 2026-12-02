/**
 * Import popular RSS feeds to catalog
 * 
 * Usage: tsx src/scripts/importFeeds.ts <API_KEY>
 */

import { handleSubmitFeed } from '../handlers/discover.js';
import { authenticate } from '../lib/auth.js';

// Popular RSS feeds to import
const POPULAR_FEEDS = [
  // Programming & Tech
  { url: 'https://blog.rust-lang.org/feed.xml', topics: ['rust', 'programming'] },
  { url: 'https://this-week-in-rust.org/rss.xml', topics: ['rust', 'programming'] },
  { url: 'https://without.boats/index.xml', topics: ['rust', 'programming'] },
  { url: 'https://techcrunch.com/feed/', topics: ['tech', 'news', 'startup'] },
  { url: 'https://news.ycombinator.com/rss', topics: ['tech', 'programming', 'startup'] },
  { url: 'https://github.blog/feed/', topics: ['programming', 'tech', 'github'] },
  
  // JavaScript & Web
  { url: 'https://javascript.plainenglish.io/feed', topics: ['javascript', 'programming', 'web'] },
  { url: 'https://css-tricks.com/feed/', topics: ['css', 'web', 'design'] },
  { url: 'https://dev.to/feed', topics: ['programming', 'web', 'tech'] },
  
  // Python
  { url: 'https://blog.python.org/feeds/posts/default', topics: ['python', 'programming'] },
  { url: 'https://realpython.com/atom.xml', topics: ['python', 'programming'] },
  
  // Go
  { url: 'https://go.dev/blog/feed.atom', topics: ['go', 'programming'] },
  
  // AI & Machine Learning
  { url: 'https://openai.com/blog/rss/', topics: ['ai', 'ml', 'tech'] },
  { url: 'https://ai.googleblog.com/feeds/posts/default', topics: ['ai', 'ml', 'tech'] },
  { url: 'https://www.deepmind.com/blog/rss.xml', topics: ['ai', 'ml', 'research'] },
  
  // Japanese Tech
  { url: 'https://qiita.com/popular-items/feed', topics: ['programming', 'tech'], lang: 'ja' },
  { url: 'https://zenn.dev/feed', topics: ['programming', 'tech'], lang: 'ja' },
  { url: 'https://dev.classmethod.jp/feed/', topics: ['programming', 'aws', 'tech'], lang: 'ja' },
  
  // Japanese News
  { url: 'https://www.asahi.com/rss/asahi/newsheadlines.rdf', topics: ['news', 'politics'], lang: 'ja' },
  { url: 'https://www.nikkei.com/rss/', topics: ['news', 'business', 'economy'], lang: 'ja' },
  
  // Design
  { url: 'https://www.smashingmagazine.com/feed/', topics: ['design', 'web', 'ux'] },
  { url: 'https://www.nngroup.com/feed/rss/', topics: ['ux', 'design', 'research'] },
  
  // Security
  { url: 'https://krebsonsecurity.com/feed/', topics: ['security', 'cybersecurity', 'tech'] },
  { url: 'https://www.schneier.com/blog/atom.xml', topics: ['security', 'cryptography', 'tech'] },
  
  // Databases
  { url: 'https://planetpostgresql.org/rss20.xml', topics: ['database', 'postgresql', 'tech'] },
  
  // Cloud & DevOps
  { url: 'https://aws.amazon.com/blogs/aws/feed/', topics: ['aws', 'cloud', 'devops'] },
  { url: 'https://kubernetes.io/feed.xml', topics: ['kubernetes', 'devops', 'cloud'] },
];

async function importFeeds(apiKey: string) {
  console.log('🚀 Starting feed import...\n');
  
  // Authenticate
  const userId = await authenticate(apiKey);
  if (!userId) {
    console.error('❌ Invalid API key');
    process.exit(1);
  }
  
  console.log(`✅ Authenticated as user: ${userId}\n`);
  
  let successCount = 0;
  let skipCount = 0;
  let errorCount = 0;
  
  for (const feed of POPULAR_FEEDS) {
    try {
      console.log(`📡 Importing: ${feed.url}`);
      
      const result = await handleSubmitFeed(feed.url, feed.topics, userId);
      
      if (result.existing) {
        console.log(`   ⏭️  Already exists: ${result.feedId}`);
        skipCount++;
      } else {
        console.log(`   ✅ Added: ${result.feedId} (topics: ${feed.topics.join(', ')})`);
        successCount++;
      }
      
      // Rate limiting: wait 500ms between requests
      await new Promise(resolve => setTimeout(resolve, 500));
      
    } catch (error: any) {
      console.error(`   ❌ Failed: ${error.message}`);
      errorCount++;
    }
  }
  
  console.log('\n📊 Import Summary:');
  console.log(`   ✅ Successfully added: ${successCount}`);
  console.log(`   ⏭️  Already existed: ${skipCount}`);
  console.log(`   ❌ Failed: ${errorCount}`);
  console.log(`   📦 Total attempted: ${POPULAR_FEEDS.length}`);
}

// Run import
const apiKey = process.argv[2];

if (!apiKey) {
  console.error('Usage: tsx src/scripts/importFeeds.ts <API_KEY>');
  process.exit(1);
}

// Set environment variable for DynamoDB table
process.env.DYNAMODB_TABLE = process.env.DYNAMODB_TABLE || 'rsspresso-prd';

importFeeds(apiKey).catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
