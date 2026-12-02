import { parseFeed, validateFeed } from './feed-parser.js';

describe('feed parsing', () => {
  it('rejects malformed XML', () => {
    expect(() => parseFeed('<rss><channel><title>Broken</channel></rss>')).toThrow('Invalid XML');
  });

  it('accepts a valid feed before it has articles', () => {
    const feed = parseFeed('<rss version="2.0"><channel><title>New feed</title><link>https://example.com/</link></channel></rss>');
    expect(feed.items).toEqual([]);
    expect(validateFeed(feed).valid).toBe(true);
  });

  it('rejects an empty feed without a title', () => {
    const feed = parseFeed('<rss version="2.0"><channel><link>https://example.com/</link></channel></rss>');
    expect(validateFeed(feed).valid).toBe(false);
  });

  it('does not expose unsafe article links', () => {
    const feed = parseFeed('<rss version="2.0"><channel><title>News</title><link>https://example.com/</link><item><title>Bad</title><link>javascript:alert(1)</link></item></channel></rss>');
    expect(feed.items).toEqual([]);
  });

  it('resolves relative RSS links against the final feed URL', () => {
    const feed = parseFeed('<rss version="2.0"><channel><title>News</title><link>/</link><item><title>Article</title><link>post</link></item></channel></rss>', 'https://example.com/blog/feed.xml');
    expect(feed.link).toBe('https://example.com/');
    expect(feed.items[0].link).toBe('https://example.com/blog/post');
  });

  it('resolves Atom xml:base and rejects unsafe schemes', () => {
    const feed = parseFeed('<feed xmlns="http://www.w3.org/2005/Atom" xml:base="/news/"><title>News</title><link href="/"/><entry xml:base="2026/"><title>Article</title><link href="one"/></entry><entry><title>Bad</title><link href="javascript:alert(1)"/></entry></feed>', 'https://example.com/feed.xml');
    expect(feed.items.map(item => item.link)).toEqual(['https://example.com/news/2026/one']);
  });
  it('extracts RSS feed metadata and preserves an unknown publication date', () => {
    const feed = parseFeed(`<?xml version="1.0"?><rss version="2.0"><channel>
      <title>Example</title><link>https://example.com/</link><description>Updates</description>
      <item><title>First</title><link>https://example.com/first</link><description>News</description></item>
    </channel></rss>`);
    expect(feed.title).toBe('Example');
    expect(feed.description).toBe('Updates');
    expect(feed.items).toHaveLength(1);
    expect(feed.items[0].published).toBe(0);
    expect(feed.items[0].link).toBe('https://example.com/first');
  });

  it('extracts Atom entries and their publication time', () => {
    const feed = parseFeed(`<feed xmlns="http://www.w3.org/2005/Atom"><title>Journal</title>
      <link href="https://example.com/"/><entry><title>Article</title>
      <link href="https://example.com/article"/><published>2026-01-02T03:04:05Z</published>
      </entry></feed>`);
    expect(feed.type).toBe('atom');
    expect(feed.items[0].published).toBe(Date.parse('2026-01-02T03:04:05Z'));
  });
});
