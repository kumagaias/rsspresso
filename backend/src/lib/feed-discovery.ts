import { XMLParser } from 'fast-xml-parser';
import { safeFetch } from './ssrf.js';
import { parseFeed, validateFeed, type ParsedFeed } from './feed-parser.js';

const FETCH_TIMEOUT_MS = 1800;
const MAX_FEED_CANDIDATES = 5;
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });

export interface DiscoveredFeed {
  url: string;
  title: string;
  description: string;
  type: 'rss2' | 'rss1' | 'atom';
  valid: boolean;
  error?: string;
}

export async function discoverFeeds(input: string): Promise<DiscoveredFeed[]> {
  const siteUrl = parseWebsiteUrl(input);
  const checked = new Set<string>();
  const results: DiscoveredFeed[] = [];

  const direct = await tryFeed(siteUrl.href);
  if (direct) {
    checked.add(direct.url);
    if (direct.valid) return [direct];
  }

  let feedLinks: string[] = [];
  let discoveryOrigin = siteUrl.origin;
  try {
    const { body, finalUrl } = await safeFetch(siteUrl.href, {
      timeout: FETCH_TIMEOUT_MS,
      maxSize: 2 * 1024 * 1024,
    });
    discoveryOrigin = new URL(finalUrl).origin;
    feedLinks = extractFeedLinks(body, new URL(finalUrl)).slice(0, MAX_FEED_CANDIDATES);
  } catch {
    // Continue with conventional feed paths if the page cannot be fetched.
  }

  const paths = [
    ...feedLinks,
    `${discoveryOrigin}/feed`,
    `${discoveryOrigin}/rss`,
    `${discoveryOrigin}/rss.xml`,
    `${discoveryOrigin}/atom.xml`,
    `${discoveryOrigin}/feed.xml`,
    `${discoveryOrigin}/index.xml`,
    `${discoveryOrigin}/feeds/posts/default`,
    `${discoveryOrigin}/?feed=rss2`,
  ].slice(0, MAX_FEED_CANDIDATES + 8);

  const pathResults = await Promise.all(paths.map(async url => {
    if (checked.has(url)) return null;
    checked.add(url);
    return tryFeed(url);
  }));
  results.push(...pathResults.filter((feed): feed is DiscoveredFeed => feed !== null));

  try {
    const sitemapFeeds = (await findFeedsInSitemap(`${discoveryOrigin}/sitemap.xml`))
      .slice(0, MAX_FEED_CANDIDATES);
    const sitemapResults = await Promise.all(sitemapFeeds.map(async url => {
      if (checked.has(url)) return null;
      checked.add(url);
      return tryFeed(url);
    }));
    results.push(...sitemapResults.filter((feed): feed is DiscoveredFeed => feed !== null));
  } catch {
    // A missing or invalid sitemap does not prevent the other discovery methods.
  }

  if (direct) results.unshift(direct);
  return [...new Map(results.filter(feed => feed.valid).map(feed => [feed.url, feed])).values()]
    .slice(0, MAX_FEED_CANDIDATES);
}

function parseWebsiteUrl(value: string): URL {
  if (typeof value !== 'string' || value.length > 2048) throw new Error('Invalid website URL');
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Invalid website URL');
  }
  return url;
}

async function tryFeed(url: string): Promise<DiscoveredFeed | null> {
  try {
    const { body, response, finalUrl } = await safeFetch(url, {
      timeout: FETCH_TIMEOUT_MS,
      maxSize: 2 * 1024 * 1024,
      headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
    });
    if (!response.ok) return null;

    const contentType = response.headers.get('content-type') || '';
    if (!/(xml|rss|atom)/i.test(contentType) && !body.trimStart().startsWith('<')) return null;

    const feed = parseFeed(body, finalUrl);
    const validation = validateFeed(feed);
    return {
      url: finalUrl,
      title: String(feed.title || 'Untitled Feed').slice(0, 200),
      description: String(feed.description || '').trim().slice(0, 500),
      type: feed.type,
      valid: validation.valid,
      error: validation.error,
    };
  } catch {
    return null;
  }
}

export function extractFeedLinks(html: string, baseUrl: URL): string[] {
  const tags = html.match(/<link\b[^>]*>/gi) || [];
  const urls: string[] = [];

  for (const tag of tags) {
    const attribute = (name: string) => {
      const match = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
      return match?.[1] ?? match?.[2] ?? match?.[3] ?? '';
    };
    if (!attribute('rel').toLowerCase().split(/\s+/).includes('alternate')) continue;
    if (!/^(application\/(rss|atom)\+xml|text\/xml)(?:\s*;.*)?$/i.test(attribute('type'))) continue;
    const href = attribute('href').replace(/&amp;/gi, '&');
    if (!href) continue;
    try {
      const url = new URL(href, baseUrl);
      if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) {
        urls.push(url.href);
      }
    } catch {
      continue;
    }
  }
  return [...new Set(urls)];
}

async function findFeedsInSitemap(
  sitemapUrl: string,
  visited = new Set<string>(),
  depth = 0
): Promise<string[]> {
  if (visited.has(sitemapUrl) || depth > 1) return [];
  visited.add(sitemapUrl);

  try {
    const { body } = await safeFetch(sitemapUrl, {
      timeout: FETCH_TIMEOUT_MS,
      maxSize: 2 * 1024 * 1024,
    });
    const parsed = parser.parse(body);
    const locations = getLocations(parsed?.urlset?.url);
    const feedUrls = locations.filter(url => /feed|rss|atom/i.test(url));
    if (feedUrls.length) return feedUrls.slice(0, MAX_FEED_CANDIDATES);

    const childSitemaps = getLocations(parsed?.sitemapindex?.sitemap).slice(0, 2);
    const nested = await Promise.all(childSitemaps.map(url => findFeedsInSitemap(url, visited, depth + 1)));
    return nested.flat().slice(0, MAX_FEED_CANDIDATES);
  } catch {
    return [];
  }
}

function getLocations(value: unknown): string[] {
  if (!value) return [];
  const entries = Array.isArray(value) ? value : [value];
  return entries
    .map(entry => (entry as { loc?: unknown })?.loc)
    .filter((loc): loc is string => typeof loc === 'string' && loc.length <= 2048 && loc.startsWith('http'));
}

export async function fetchFeed(url: string): Promise<ParsedFeed> {
  const { body, response, finalUrl } = await safeFetch(url, {
    headers: {
      Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
    },
    timeout: 10_000,
    maxSize: 5 * 1024 * 1024,
  });
  if (!response.ok) throw new Error('Feed request failed');

  const feed = parseFeed(body, finalUrl);
  const validation = validateFeed(feed);
  if (!validation.valid) throw new Error('Feed validation failed');
  return feed;
}
