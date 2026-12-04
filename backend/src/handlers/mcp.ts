import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { authenticate } from '../lib/auth.js';
import { mcpOAuthSettings } from '../lib/mcp-oauth-config.js';
import { authenticateOAuthToken } from '../lib/mcp-oauth-runtime.js';
import { checkRateLimit, consumeRateLimit } from '../lib/rateLimit.js';
import { getClientIp, jsonResponse, parseJsonBody, HttpError, headerValue } from '../lib/http.js';
import {
  handleDiscoverFeeds,
  handleSubmitFeed,
  handleSubscribe,
  handleUnsubscribe,
  handleListSubscriptions,
} from './discover.js';
import { handleGetDigest, handleSetInterests, handleGetInterests } from './digest.js';
import { handleSearchCatalog, handleReportFeed } from './catalog.js';
import { handleCheckFeedHealth, handleResurrectFeed } from './health.js';
import { suggestTopicFeeds } from './chat.js';
import { handleGetFeedArticles } from './articles.js';

const MCP_TOOLS = [
  {
    name: 'search_catalog',
    description: 'Search the feed catalog by a free-form topic and language.',
    inputSchema: objectSchema({
      topic: { type: 'string', maxLength: 80 },
      lang: { type: 'string', enum: ['en', 'ja'] },
      limit: { type: 'number', minimum: 1, maximum: 50 },
    }),
  },
  {
    name: 'suggest_feeds',
    description: 'Suggest and validate publisher feeds for a topic, then add validated feeds to the catalog when possible.',
    inputSchema: objectSchema({
      topic: { type: 'string', maxLength: 80 },
      lang: { type: 'string', enum: ['en', 'ja'] },
    }, ['topic']),
  },
  {
    name: 'discover_feeds',
    description: 'Find and validate RSS or Atom feeds on a public website.',
    inputSchema: objectSchema({ url: { type: 'string', maxLength: 2048 } }, ['url']),
  },
  {
    name: 'submit_feed',
    description: 'Validate a feed and add it to the public catalog.',
    inputSchema: objectSchema({
      url: { type: 'string', maxLength: 2048 },
      topics: { type: 'array', maxItems: 5, items: { type: 'string', maxLength: 80 } },
    }, ['url']),
  },
  {
    name: 'subscribe',
    description: 'Subscribe to a catalog feed by ID or URL.',
    inputSchema: objectSchema({ feed_id_or_url: { type: 'string', maxLength: 2048 } }, ['feed_id_or_url']),
  },
  {
    name: 'unsubscribe',
    description: 'Unsubscribe from a feed.',
    inputSchema: objectSchema({ feed_id_or_url: { type: 'string', maxLength: 2048 } }, ['feed_id_or_url']),
  },
  { name: 'list_subscriptions', description: 'List all subscribed feeds.', inputSchema: objectSchema({}) },
  {
    name: 'set_interests',
    description: 'Set free-form interest keywords for digest filtering.',
    inputSchema: objectSchema({ keywords: { type: 'array', maxItems: 20, items: { type: 'string', maxLength: 80 } } }, ['keywords']),
  },
  { name: 'get_interests', description: 'Get current interest keywords.', inputSchema: objectSchema({}) },
  {
    name: 'get_feed_articles',
    description: 'Read recently cached article titles and links from a catalog feed.',
    inputSchema: objectSchema({
      feed_id: { type: 'string', maxLength: 100 },
      limit: { type: 'number', minimum: 1, maximum: 50 },
    }, ['feed_id']),
  },
  {
    name: 'get_digest',
    description: 'Get unread articles that match the user’s interests.',
    inputSchema: objectSchema({
      since: { type: 'number', minimum: 0 },
      limit: { type: 'number', minimum: 1, maximum: 50 },
      budget_tokens: { type: 'number', minimum: 100, maximum: 8000 },
    }),
  },
  {
    name: 'report_feed',
    description: 'Report a feed for review.',
    inputSchema: objectSchema({ feed_id: { type: 'string', maxLength: 100 }, reason: { type: 'string', maxLength: 500 } }, ['feed_id', 'reason']),
  },
  {
    name: 'check_feed_health',
    description: 'Check the health status of a feed.',
    inputSchema: objectSchema({ feed_id_or_url: { type: 'string', maxLength: 2048 } }, ['feed_id_or_url']),
  },
  {
    name: 'resurrect_feed',
    description: 'Try to find a working location for a failing feed.',
    inputSchema: objectSchema({ feed_id_or_url: { type: 'string', maxLength: 2048 } }, ['feed_id_or_url']),
  },
];

export async function handleMcp(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  // Bound aggregate work even if a caller reaches a public origin directly
  // and supplies a forged viewer-address header.
  const totalLimit = await consumeRateLimit('mcp_total', 'all', 5000, 60 * 60 * 1000);
  if (!totalLimit.allowed) {
    return jsonResponse(event, 429, { error: 'Request limit reached. Try again later.' });
  }
  const ipLimit = await consumeRateLimit('mcp_ip', getClientIp(event), 300, 60 * 60 * 1000);
  if (!ipLimit.allowed) {
    return jsonResponse(event, 429, {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32000, message: 'Request limit reached. Try again later.' },
    }, {
      'X-RateLimit-Limit': '300',
      'X-RateLimit-Remaining': '0',
      'X-RateLimit-Reset': String(Math.floor(ipLimit.resetAt / 1000)),
    });
  }

  const body = parseJsonBody(event, 64 * 1024);
  if (body.jsonrpc !== '2.0' || typeof body.method !== 'string' || body.method.length > 64) {
    throw new HttpError('Invalid JSON-RPC request', 400);
  }

  const oauth = mcpOAuthSettings();
  if (body.method === 'initialize' && !oauth) return initializeResponse(event, body);

  const authorization = headerValue(event.headers, 'authorization');
  const apiKey = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  let userId: string | null = null;
  if (apiKey && apiKey.length <= 8192) {
    if (oauth && apiKey.includes('.')) userId = await authenticateOAuthToken(apiKey, oauth);
    else if (apiKey.length <= 256) userId = await authenticate(apiKey);
  }
  if (!userId) {
    const headers: Record<string, string> = oauth ? { 'WWW-Authenticate': `Bearer resource_metadata="${oauth.metadataUrl}"` } : {};
    return jsonResponse(event, 401, { error: 'Missing or invalid Authorization header' }, headers);
  }
  if (body.method === 'initialize') return initializeResponse(event, body);

  const rateLimit = await checkRateLimit(userId);
  const rateHeaders = {
    'X-RateLimit-Limit': '100',
    'X-RateLimit-Remaining': String(rateLimit.remaining),
    'X-RateLimit-Reset': String(Math.floor(rateLimit.resetAt / 1000)),
  };
  if (!rateLimit.allowed) {
    return jsonResponse(event, 429, {
      jsonrpc: '2.0',
      id: body.id ?? null,
      error: { code: -32000, message: 'Rate limit exceeded. Try again later.' },
    }, { ...rateHeaders, 'Retry-After': String(Math.max(1, Math.ceil((rateLimit.resetAt - Date.now()) / 1000))) });
  }

  if (body.method === 'notifications/initialized' && body.id === undefined) {
    const response = jsonResponse(event, 202, {}, rateHeaders) as APIGatewayProxyStructuredResultV2;
    return { ...response, body: '' };
  }

  if (body.method === 'tools/list') {
    return jsonResponse(event, 200, {
      jsonrpc: '2.0',
      id: body.id ?? null,
      result: { tools: MCP_TOOLS },
    }, rateHeaders);
  }

  if (body.method !== 'tools/call') {
    return jsonResponse(event, 200, {
      jsonrpc: '2.0',
      id: body.id ?? null,
      error: { code: -32601, message: 'Method not found' },
    }, rateHeaders);
  }

  const params = isRecord(body.params) ? body.params : {};
  const name = typeof params.name === 'string' ? params.name : '';
  try {
    const result = await handleToolCall(name, params.arguments, userId);
    return jsonResponse(event, 200, {
      jsonrpc: '2.0',
      id: body.id ?? null,
      result: { content: [{ type: 'text', text: JSON.stringify(result) }] },
    }, rateHeaders);
  } catch {
    return jsonResponse(event, 200, {
      jsonrpc: '2.0',
      id: body.id ?? null,
      error: { code: -32602, message: 'Tool request failed validation or could not be completed.' },
    }, rateHeaders);
  }
}

async function handleToolCall(name: string, rawArgs: unknown, userId: string): Promise<unknown> {
  const args = isRecord(rawArgs) ? rawArgs : {};
  switch (name) {
    case 'search_catalog': {
      const topic = optionalString(args.topic, 80);
      const lang = args.lang === undefined ? undefined : enumValue(args.lang, ['en', 'ja']);
      const limit = optionalInteger(args.limit, 1, 50) ?? 20;
      return handleSearchCatalog(topic, lang, limit);
    }
    case 'discover_feeds':
      return handleDiscoverFeeds(validHttpUrl(args.url), userId);
    case 'suggest_feeds': {
      const topic = requiredString(args.topic, 80);
      const lang = args.lang === undefined ? 'en' : enumValue(args.lang, ['en', 'ja']);
      const quota = await consumeRateLimit('discover_daily', userId, 50, 24 * 60 * 60 * 1000);
      if (!quota.allowed) throw new HttpError('Daily discovery quota exceeded', 429);
      const feeds = await suggestTopicFeeds(topic, lang);
      return { feeds, total: feeds.length };
    }
    case 'submit_feed':
      return handleSubmitFeed(validHttpUrl(args.url), freeFormStrings(args.topics, 5, 80), userId);
    case 'subscribe':
      return handleSubscribe(requiredString(args.feed_id_or_url, 2048), userId);
    case 'unsubscribe':
      return handleUnsubscribe(requiredString(args.feed_id_or_url, 2048), userId);
    case 'list_subscriptions':
      return handleListSubscriptions(userId);
    case 'set_interests':
      return handleSetInterests(userId, freeFormStrings(args.keywords, 20, 80));
    case 'get_interests':
      return handleGetInterests(userId);
    case 'get_digest':
      return handleGetDigest(userId, {
        since: optionalNumber(args.since, 0),
        limit: optionalInteger(args.limit, 1, 50) ?? 20,
        budget_tokens: optionalInteger(args.budget_tokens, 100, 8000) ?? 2000,
      });
    case 'get_feed_articles':
      return handleGetFeedArticles(requiredString(args.feed_id, 100), optionalInteger(args.limit, 1, 50) ?? 20);
    case 'report_feed':
      return handleReportFeed(requiredString(args.feed_id, 100), requiredString(args.reason, 500), userId);
    case 'check_feed_health':
      return handleCheckFeedHealth(requiredString(args.feed_id_or_url, 2048), userId);
    case 'resurrect_feed':
      return handleResurrectFeed(requiredString(args.feed_id_or_url, 2048), userId);
    default:
      throw new HttpError('Unknown tool', 400);
  }
}

function objectSchema(properties: Record<string, unknown>, required: string[] = []) {
  return { type: 'object', properties, required, additionalProperties: false };
}

function initializeResponse(event: APIGatewayProxyEventV2, body: Record<string, unknown>): APIGatewayProxyResultV2 {
  const params = isRecord(body.params) ? body.params : {};
  const protocolVersion = params.protocolVersion === '2024-11-05' ? '2024-11-05' : '2025-03-26';
  return jsonResponse(event, 200, {
    jsonrpc: '2.0', id: body.id ?? null,
    result: { protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'rsspresso', version: '1.0.0' } },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function requiredString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new HttpError('Invalid string value', 400);
  }
  return value.trim();
}

function optionalString(value: unknown, maxLength: number): string | undefined {
  return value === undefined ? undefined : requiredString(value, maxLength);
}

function optionalNumber(value: unknown, minimum: number): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum) throw new HttpError('Invalid number', 400);
  return value;
}

function optionalInteger(value: unknown, minimum: number, maximum: number): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > maximum) {
    throw new HttpError('Invalid number', 400);
  }
  return value;
}

function freeFormStrings(value: unknown, maxItems: number, maxLength: number): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > maxItems) throw new HttpError('Invalid list', 400);
  return value.map(item => requiredString(item, maxLength));
}

function enumValue<T extends string>(value: unknown, values: readonly T[]): T {
  if (typeof value !== 'string' || !values.includes(value as T)) throw new HttpError('Invalid value', 400);
  return value as T;
}

function validHttpUrl(value: unknown): string {
  const input = requiredString(value, 2048);
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new HttpError('A valid HTTP or HTTPS URL is required', 400);
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new HttpError('A valid HTTP or HTTPS URL is required', 400);
  }
  return url.href;
}
