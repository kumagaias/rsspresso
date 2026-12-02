/**
 * RSS/Atom Feed Parser
 * 
 * Supports:
 * - RSS 2.0
 * - RSS 1.0 (RDF)
 * - Atom 1.0
 * 
 * Extracts: title, link, description, items with pub dates
 */

import { XMLParser, XMLValidator } from 'fast-xml-parser';

export interface FeedItem {
  title: string;
  link: string;
  summary: string;
  published: number; // Unix timestamp
  guid?: string;
}

export interface ParsedFeed {
  title: string;
  link: string;
  description?: string;
  language?: string;
  items: FeedItem[];
  type: 'rss2' | 'rss1' | 'atom';
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  parseAttributeValue: false,
});

/**
 * Parse RSS/Atom feed XML
 */
export function parseFeed(xml: string, baseUrl?: string): ParsedFeed {
  if (XMLValidator.validate(xml) !== true) throw new Error('Invalid XML');
  const parsed = parser.parse(xml);
  
  // Detect feed type
  if (parsed.rss && parsed.rss.channel) {
    return parseRSS2(parsed.rss.channel, baseUrl);
  }
  
  if (parsed['rdf:RDF'] && parsed['rdf:RDF'].channel) {
    return parseRSS1(parsed['rdf:RDF'], baseUrl);
  }
  
  if (parsed.feed) {
    return parseAtom(parsed.feed, baseUrl);
  }
  
  throw new Error('Unknown feed format');
}

/**
 * Parse RSS 2.0
 */
function parseRSS2(channel: any, baseUrl?: string): ParsedFeed {
  const items: FeedItem[] = [];
  const rawItems = Array.isArray(channel.item) ? channel.item : [channel.item].filter(Boolean);
  
  for (const item of rawItems) {
    const title = getText(item.title);
    const link = resolveLink(getText(item.link), baseUrl);
    
    if (!title || !isHttpLink(link)) continue;
    
    const summary = getText(item.description) || getText(item['content:encoded']) || '';
    const published = parseDate(
      item.pubDate || item.pubdate || item['dc:date']
    );
    const guid = getText(item.guid) || link;
    
    items.push({
      title: cleanText(title),
      link: cleanText(link),
      summary: cleanText(summary).slice(0, 500),
      published,
      guid,
    });
  }
  
  return {
    title: getText(channel.title),
    link: resolveLink(getText(channel.link), baseUrl),
    description: getText(channel.description),
    language: getText(channel.language),
    items,
    type: 'rss2',
  };
}

/**
 * Parse RSS 1.0 (RDF)
 */
function parseRSS1(rdf: any, baseUrl?: string): ParsedFeed {
  const channel = rdf.channel;
  const items: FeedItem[] = [];
  const rawItems = Array.isArray(rdf.item) ? rdf.item : [rdf.item].filter(Boolean);
  
  for (const item of rawItems) {
    const title = getText(item.title);
    const link = resolveLink(getText(item.link), baseUrl);
    
    if (!title || !isHttpLink(link)) continue;
    
    const summary = getText(item.description) || getText(item['content:encoded']) || '';
    const published = parseDate(item['dc:date']);
    const guid = getText(item['rdf:about']) || link;
    
    items.push({
      title: cleanText(title),
      link: cleanText(link),
      summary: cleanText(summary).slice(0, 500),
      published,
      guid,
    });
  }
  
  return {
    title: getText(channel.title),
    link: resolveLink(getText(channel.link), baseUrl),
    description: getText(channel.description),
    language: getText(channel['dc:language']),
    items,
    type: 'rss1',
  };
}

/**
 * Parse Atom 1.0
 */
function parseAtom(feed: any, baseUrl?: string): ParsedFeed {
  baseUrl = resolveLink(feed['@_xml:base'] || '', baseUrl) || baseUrl;
  const items: FeedItem[] = [];
  const rawEntries = Array.isArray(feed.entry) ? feed.entry : [feed.entry].filter(Boolean);
  
  for (const entry of rawEntries) {
    const title = getText(entry.title);
    
    // Link can be string or object
    let link = '';
    if (typeof entry.link === 'string') {
      link = entry.link;
    } else if (entry.link?.['@_href']) {
      link = entry.link['@_href'];
    } else if (Array.isArray(entry.link)) {
      const alternate = entry.link.find((l: any) => l['@_rel'] === 'alternate' || !l['@_rel']);
      link = alternate?.['@_href'] || '';
    }
    
    link = resolveLink(link, resolveLink(entry['@_xml:base'] || '', baseUrl) || baseUrl);
    if (!title || !isHttpLink(link)) continue;
    
    const summary = getText(entry.summary) || getText(entry.content) || '';
    const published = parseDate(entry.published || entry.updated);
    const guid = getText(entry.id) || link;
    
    items.push({
      title: cleanText(title),
      link: cleanText(link),
      summary: cleanText(summary).slice(0, 500),
      published,
      guid,
    });
  }
  
  // Feed link
  let feedLink = '';
  if (typeof feed.link === 'string') {
    feedLink = feed.link;
  } else if (feed.link?.['@_href']) {
    feedLink = feed.link['@_href'];
  } else if (Array.isArray(feed.link)) {
    const alternate = feed.link.find((l: any) => l['@_rel'] === 'alternate' || !l['@_rel']);
    feedLink = alternate?.['@_href'] || '';
  }
  
  return {
    title: getText(feed.title),
    link: resolveLink(feedLink, baseUrl),
    description: getText(feed.subtitle),
    language: undefined, // Atom doesn't have a standard language field
    items,
    type: 'atom',
  };
}

/**
 * Extract text from XML node (handles both string and object)
 */
function getText(node: any): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node['#text']) return node['#text'];
  return '';
}

/**
 * Clean HTML tags and normalize whitespace
 */
function cleanText(text: string): string {
  return text
    .replace(/<[^>]*>/g, '') // Remove HTML tags
    .replace(/\s+/g, ' ') // Normalize whitespace
    .trim();
}

/**
 * Parse various date formats to Unix timestamp
 */
function parseDate(dateStr: any): number {
  if (!dateStr) return 0;
  
  const str = getText(dateStr);
  if (!str) return 0;
  
  try {
    const timestamp = Date.parse(str);
    if (isNaN(timestamp)) return 0;
    return timestamp;
  } catch {
    return 0;
  }
}

/**
 * Validate feed has minimum required fields
 */
export function validateFeed(feed: ParsedFeed): { valid: boolean; error?: string } {
  if (!feed.title || feed.title.length === 0) {
    return { valid: false, error: 'Feed has no title' };
  }
  
  if (!isHttpLink(feed.link)) {
    return { valid: false, error: 'Feed has no link' };
  }
  
  // Check that at least one item has required fields
  const validItems = feed.items.filter(item => item.title && isHttpLink(item.link));
  if (feed.items.length > 0 && validItems.length === 0) {
    return { valid: false, error: 'No valid items in feed' };
  }
  
  return { valid: true };
}

function isHttpLink(value: string): boolean {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function resolveLink(value: string, baseUrl?: string): string {
  if (!value) return '';
  try {
    const url = new URL(value, baseUrl);
    return isHttpLink(url.href) ? url.href : '';
  } catch {
    return '';
  }
}

/**
 * Detect language from feed content (simple heuristic)
 */
export function detectLanguage(feed: ParsedFeed): string {
  if (feed.language) {
    return feed.language.split('-')[0].toLowerCase();
  }
  
  // Sample text from feed
  const sampleText = [
    feed.title,
    feed.description || '',
    ...feed.items.slice(0, 5).map(i => i.title + ' ' + i.summary)
  ].join(' ');
  
  // Simple heuristic: check for Japanese characters
  if (/[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(sampleText)) {
    return 'ja';
  }
  
  // Check for Chinese characters (Hanzi)
  if (/[\u4E00-\u9FFF]/.test(sampleText)) {
    return 'zh';
  }
  
  // Check for Korean characters
  if (/[\uAC00-\uD7AF]/.test(sampleText)) {
    return 'ko';
  }
  
  // Default to English
  return 'en';
}

/**
 * Extract topics from feed (simple keyword extraction)
 */
export function extractTopics(feed: ParsedFeed): string[] {
  const text = [
    feed.title,
    feed.description || ''
  ].join(' ').toLowerCase();
  
  // Common topic keywords
  const topicKeywords = {
    programming: ['programming', 'developer', 'code', 'software', 'tech'],
    javascript: ['javascript', 'js', 'node', 'react', 'vue', 'angular'],
    python: ['python', 'django', 'flask', 'pandas'],
    rust: ['rust', 'cargo', 'rustlang'],
    go: ['golang', 'go language'],
    ai: ['ai', 'machine learning', 'deep learning', 'neural', 'llm'],
    web: ['web', 'html', 'css', 'frontend', 'backend'],
    mobile: ['mobile', 'ios', 'android', 'react native', 'flutter'],
    devops: ['devops', 'kubernetes', 'docker', 'aws', 'cloud'],
    security: ['security', 'infosec', 'cybersecurity', 'vulnerability'],
    design: ['design', 'ui', 'ux', 'figma'],
    startup: ['startup', 'entrepreneur', 'business', 'venture'],
    science: ['science', 'research', 'physics', 'biology', 'chemistry'],
    news: ['news', 'daily', 'today'],
    blog: ['blog', 'personal', 'thoughts'],
  };
  
  const topics: string[] = [];
  
  for (const [topic, keywords] of Object.entries(topicKeywords)) {
    for (const keyword of keywords) {
      if (text.includes(keyword)) {
        topics.push(topic);
        break;
      }
    }
  }
  
  return topics.length > 0 ? topics : ['general'];
}

/**
 * Fetch and parse a feed from URL (with SSRF protection)
 */
export async function fetchFeed(url: string): Promise<ParsedFeed> {
  const { safeFetch } = await import('./ssrf.js');
  
  const result = await safeFetch(url, {
    headers: {
      'User-Agent': 'rsspresso/1.0 (+https://rsspresso.kumagaias.com/bot)',
      'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
    },
    timeout: 10000,
  });

  if (!result.response.ok) {
    throw new Error(`HTTP ${result.response.status}: ${result.response.statusText}`);
  }

  const xml = result.body;
  const feed = parseFeed(xml, result.finalUrl);

  const validation = validateFeed(feed);
  if (!validation.valid) {
    throw new Error(`Invalid feed: ${validation.error}`);
  }

  return feed;
}
