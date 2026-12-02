/** Import public feed URLs, validating each before adding metadata to the catalog.
 * Usage: npx tsx src/scripts/collect-validated-feeds.ts urls.txt [--apply] [--limit=N]
 * Each input line is a URL. Dry-run is the default; the source list's license
 * and each publisher's content policy must be reviewed independently.
 */
import { readFile } from 'node:fs/promises';
import { fetchFeed } from '../lib/feed-discovery.js';
import { saveFeedToCatalog } from '../lib/feed-catalog.js';
import { extractTopics } from '../lib/feed-parser.js';
import { hasRecentItems, safeCandidate } from '../lib/feed-candidate.js';

async function main() {
const file = process.argv[2];
const apply = process.argv.includes('--apply');
const limitArg = process.argv.find(arg => arg.startsWith('--limit='));
const limit = limitArg ? Number(limitArg.slice(8)) : 1000;
if (!file || !Number.isSafeInteger(limit) || limit < 1 || limit > 10000) {
  throw new Error('Usage: collect-validated-feeds.ts urls.txt [--apply] [--limit=1..10000]');
}

const lines = (await readFile(file, 'utf8')).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
const candidates = [...new Set(lines)].filter(safeCandidate);
let next = 0;
let valid = 0;
let added = 0;
let existing = 0;
let failed = 0;
const busyHosts = new Set<string>();

async function worker() {
  while (valid < limit) {
    const index = next++;
    if (index >= candidates.length) return;
    const url = candidates[index];
    const host = new URL(url).hostname;
    if (busyHosts.has(host)) continue;
    busyHosts.add(host);
    let counted = false;
    try {
      const feed = await fetchFeed(url);
      // A working but abandoned or empty feed does not count towards the goal.
      if (!hasRecentItems(feed)) {
        failed++;
        continue;
      }
      if (valid >= limit) return;
      valid++;
      counted = true;
      if (apply) {
        const result = await saveFeedToCatalog(url, feed, extractTopics(feed));
        if (result.existing) existing++; else added++;
      }
      if (valid % 25 === 0) console.log(JSON.stringify({ checked: index + 1, valid, added, existing, failed }));
    } catch {
      if (counted) valid--;
      failed++;
    } finally {
      busyHosts.delete(host);
    }
  }
}

await Promise.all(Array.from({ length: 12 }, () => worker()));
console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', candidates: candidates.length, checked: Math.min(next, candidates.length), valid, added, existing, failed }));
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Collection failed');
  process.exitCode = 1;
});
