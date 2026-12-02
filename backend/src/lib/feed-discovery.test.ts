import { discoverFeeds, extractFeedLinks } from './feed-discovery.js';
import { safeFetch } from './ssrf.js';

jest.mock('./ssrf.js', () => ({ safeFetch: jest.fn() }));

describe('HTML feed discovery', () => {
  it('finds alternate feeds regardless of attribute order and rel values', () => {
    const html = `<link href="/rss.xml" type="application/rss+xml" rel="alternate stylesheet">
      <link type='application/atom+xml; charset=utf-8' href='/atom.xml' rel='alternate'>
      <link href="javascript:alert(1)" rel="alternate" type="application/rss+xml">`;
    expect(extractFeedLinks(html, new URL('https://example.com/'))).toEqual([
      'https://example.com/rss.xml', 'https://example.com/atom.xml',
    ]);
  });

  it('decodes ampersands in feed URL attributes', () => {
    const html = '<link rel="alternate" type="application/rss+xml" href="/feed?a=1&amp;b=2">';
    expect(extractFeedLinks(html, new URL('https://example.com/'))).toEqual(['https://example.com/feed?a=1&b=2']);
  });

  it('tries conventional paths on the redirected host', async () => {
    (safeFetch as jest.Mock).mockImplementation(async (url: string) => {
      if (url === 'https://old.example/') return { response: { ok: true, headers: { get: () => 'text/html' } }, body: '<html></html>', finalUrl: 'https://new.example/' };
      if (url === 'https://new.example/feed') return { response: { ok: true, headers: { get: () => 'application/rss+xml' } }, body: '<rss version="2.0"><channel><title>News</title><link>https://new.example/</link></channel></rss>', finalUrl: url };
      throw new Error('not found');
    });
    const feeds = await discoverFeeds('https://old.example/');
    expect(feeds).toEqual([expect.objectContaining({ url: 'https://new.example/feed', valid: true })]);
  });
});
