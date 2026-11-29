/**
 * Feed Discovery
 * 
 * Find RSS/Atom feeds from a website URL
 */

import { safeFetch } from './ssrf.js';
import { parseFeed, validateFeed, ParsedFeed } from './feed-parser.js';
import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
});

export interface DiscoveredFeed {
  url: string;
  title: string;
  type: 'rss2' | 'rss1' | 'atom';
  valid: boolean;
  error?: string;
}

/**
 * Discover feeds from a website URL
 */
export async function discoverFeeds(url: string): Promise<DiscoveredFeed[]> {
  const discovered: DiscoveredFeed[] = [];
  const checked = new Set<string>();

  // Method 1: Try the URL directly (might already be a feed)
  try {
    const result = await tryFeed(url);
    if (result) {
      discovered.push(result);
      checked.add(result.url);
    }
  } catch (error) {
    // Not a feed, continue to other methods
  }

  // Method 2: Parse HTML for <link rel="alternate"> tags
  try {
    const { body, finalUrl } = await safeFetch(url, { followRedirects: true });
    const baseUrl = new URL(finalUrl);

    // Extract feed links from HTML
    const feedLinks = extractFeedLinks(body, baseUrl);

    for (const feedUrl of feedLinks) {
      if (checked.has(feedUrl)) continue;
      checked.add(feedUrl);

      try {
        const result = await tryFeed(feedUrl);
        if (result) {
          discovered.push(result);
        }
      } catch (error) {
        // Skip invalid feeds
      }
    }
  } catch (error) {
    // HTML fetch failed, continue to common paths
  }

  // Method 3: Try common feed paths
  const baseUrl = new URL(url);
  const origin = baseUrl.origin;
  const commonPaths = [
    '/feed',
    '/rss',
    '/rss.xml',
    '/atom.xml',
    '/feed.xml',
    '/index.xml',
    '/feeds/posts/default', // Blogger
    '/?feed=rss2', // WordPress
  ];

  for (const path of commonPaths) {
    const feedUrl = `${origin}${path}`;
    if (checked.has(feedUrl)) continue;
    checked.add(feedUrl);

    try {
      const result = await tryFeed(feedUrl);
      if (result) {
        discovered.push(result);
      }
    } catch (error) {
      // Skip
    }
  }

  // Method 4: Check sitemap for feeds
  try {
    const sitemapUrl = `${origin}/sitemap.xml`;
    if (!checked.has(sitemapUrl)) {
      const feeds = await findFeedsInSitemap(sitemapUrl);
      for (const feedUrl of feeds) {
        if (checked.has(feedUrl)) continue;
        checked.add(feedUrl);

        try {
          const result = await tryFeed(feedUrl);
          if (result) {
            discovered.push(result);
          }
        } catch (error) {
          // Skip
        }
      }
    }
  } catch (error) {
    // No sitemap or error
  }

  return discovered;
}

/**
 * Try to fetch and validate a feed URL
 */
async function tryFeed(url: string): Promise<DiscoveredFeed | null> {
  try {
    const { body, response } = await safeFetch(url, {
      timeout: 10000,
      maxSize: 5 * 1024 * 1024, // 5MB
    });

    // Check Content-Type
    const contentType = response.headers.get('content-type') || '';
    const isXML = contentType.includes('xml') || contentType.includes('rss') || contentType.includes('atom');

    if (!isXML && !body.trim().startsWith('<')) {
      return null; // Not XML
    }

    // Parse feed
    const feed = parseFeed(body);
    const validation = validateFeed(feed);

    return {
      url,
      title: feed.title,
      type: feed.type,
      valid: validation.valid,
      error: validation.error,
    };
  } catch (error: any) {
    return null;
  }
}

/**
 * Extract feed links from HTML
 */
function extractFeedLinks(html: string, baseUrl: URL): string[] {
  const links: string[] = [];

  // Match <link rel="alternate" type="application/rss+xml" href="...">
  const linkRegex = /<link\s+[^>]*rel=["']alternate["'][^>]*>/gi;
  const matches = html.match(linkRegex) || [];

  for (const match of matches) {
    const typeMatch = match.match(/type=["'](application\/(?:rss|atom)\+xml|text\/xml)["']/i);
    if (!typeMatch) continue;

    const hrefMatch = match.match(/href=["']([^"']+)["']/i);
    if (!hrefMatch) continue;

    const href = hrefMatch[1];
    const absoluteUrl = new URL(href, baseUrl).href;
    links.push(absoluteUrl);
  }

  return links;
}

/**
 * Find feeds in sitemap
 */
async function findFeedsInSitemap(sitemapUrl: string): Promise<string[]> {
  const feeds: string[] = [];

  try {
    const { body } = await safeFetch(sitemapUrl, { timeout: 10000 });
    const parsed = parser.parse(body);

    // Parse sitemap
    if (parsed.urlset && parsed.urlset.url) {
      const urls = Array.isArray(parsed.urlset.url) ? parsed.urlset.url : [parsed.urlset.url];

      for (const url of urls) {
        const loc = url.loc || '';
        if (loc.includes('feed') || loc.includes('rss') || loc.includes('atom')) {
          feeds.push(loc);
        }
      }
    }

    // Parse sitemap index
    if (parsed.sitemapindex && parsed.sitemapindex.sitemap) {
      const sitemaps = Array.isArray(parsed.sitemapindex.sitemap)
        ? parsed.sitemapindex.sitemap
        : [parsed.sitemapindex.sitemap];

      // Recursively check sub-sitemaps (limit to 1 level)
      for (const sitemap of sitemaps.slice(0, 5)) {
        const loc = sitemap.loc || '';
        try {
          const subFeeds = await findFeedsInSitemap(loc);
          feeds.push(...subFeeds);
        } catch {
          // Skip
        }
      }
    }
  } catch (error) {
    // Sitemap not found or error
  }

  return feeds;
}

/**
 * Fetch and parse a single feed
 */
export async function fetchFeed(url: string): Promise<ParsedFeed> {
  const { body } = await safeFetch(url, {
    headers: {
      'User-Agent': 'rsspresso/1.0 (+https://rsspresso.kumagaias.com/bot)',
    },
  });

  const feed = parseFeed(body);
  const validation = validateFeed(feed);

  if (!validation.valid) {
    throw new Error(`Invalid feed: ${validation.error}`);
  }

  return feed;
}
