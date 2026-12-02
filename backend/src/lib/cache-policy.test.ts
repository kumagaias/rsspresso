import { ONS_RELEASE_FEED, summaryPolicyForFeed, summaryPolicyForItem } from './cache-policy.js';

test('allows only the reviewed ONS feed and ONS-owned HTTPS article links', () => {
  const feed = { url: ONS_RELEASE_FEED, cacheSummaryAllowed: true, summaryPolicy: 'ons-ogl-v3' };
  expect(summaryPolicyForFeed(ONS_RELEASE_FEED)?.id).toBe('ons-ogl-v3');
  expect(summaryPolicyForItem(feed, 'https://www.ons.gov.uk/economy')).not.toBeNull();
  expect(summaryPolicyForItem(feed, 'https://www.ons.gov.uk.evil.example/economy')).toBeNull();
  expect(summaryPolicyForItem({ ...feed, cacheSummaryAllowed: false }, 'https://www.ons.gov.uk/economy')).toBeNull();
  expect(summaryPolicyForItem({ ...feed, url: 'https://example.com/feed' }, 'https://www.ons.gov.uk/economy')).toBeNull();
});
