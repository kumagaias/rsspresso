/**
 * rsspresso Lambda Function
 * 
 * Handles:
 * - MCP JSON-RPC endpoint (/mcp)
 * - Public APIs (/v1/*)
 */

import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { authenticate, createUser } from './lib/auth.js';
import {
  handleDiscoverFeeds,
  handleSubmitFeed,
  handleSubscribe,
  handleUnsubscribe,
  handleListSubscriptions,
} from './handlers/discover.js';
import {
  handleGetDigest,
  handleSetInterests,
  handleGetInterests,
} from './handlers/digest.js';
import {
  handleSearchCatalog,
  handleCatalogAPI,
  handleGraveyardAPI,
  handleReportFeed,
} from './handlers/catalog.js';
import {
  handleCheckFeedHealth,
  handleResurrectFeed,
} from './handlers/health.js';
import { handleChat } from './handlers/chat.js';

/**
 * CORS headers
 */
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

/**
 * MCP Tool definitions
 */
const MCP_TOOLS = [
  {
    name: 'search_catalog',
    description: 'Search the rsspresso feed catalog by topic and language. Call this BEFORE web search to find existing verified feeds.',
    inputSchema: {
      type: 'object',
      properties: {
        topic: { type: 'string', description: 'Topic to search (e.g., "programming", "rust", "ai")' },
        lang: { type: 'string', description: 'Language code (e.g., "en", "ja")' },
        limit: { type: 'number', description: 'Maximum results' },
      },
    },
  },
  {
    name: 'discover_feeds',
    description: 'Discover RSS/Atom feeds from a website URL. Checks HTML links, common paths, and sitemaps.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Website URL to search for feeds' },
      },
      required: ['url'],
    },
  },
  {
    name: 'submit_feed',
    description: 'Submit a validated feed to the public catalog. Auto-detects language and topics.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Feed URL' },
        topics: { type: 'array', items: { type: 'string' }, description: 'Topics (optional)' },
      },
      required: ['url'],
    },
  },
  {
    name: 'subscribe',
    description: 'Subscribe to a feed (by ID or URL)',
    inputSchema: {
      type: 'object',
      properties: {
        feed_id_or_url: { type: 'string', description: 'Feed ID or URL' },
      },
      required: ['feed_id_or_url'],
    },
  },
  {
    name: 'unsubscribe',
    description: 'Unsubscribe from a feed',
    inputSchema: {
      type: 'object',
      properties: {
        feed_id_or_url: { type: 'string', description: 'Feed ID or URL' },
      },
      required: ['feed_id_or_url'],
    },
  },
  {
    name: 'list_subscriptions',
    description: 'List all subscribed feeds with their health status',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'set_interests',
    description: 'Set interest keywords for filtering articles',
    inputSchema: {
      type: 'object',
      properties: {
        keywords: { type: 'array', items: { type: 'string' }, description: 'Interest keywords' },
      },
      required: ['keywords'],
    },
  },
  {
    name: 'get_interests',
    description: 'Get current interest keywords',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'get_digest',
    description: 'Get filtered unread articles matching your interests. Each article includes reason-why explanation.',
    inputSchema: {
      type: 'object',
      properties: {
        since: { type: 'number', description: 'Unix timestamp to filter articles after' },
        limit: { type: 'number', description: 'Maximum articles' },
        budget_tokens: { type: 'number', description: 'Token budget for response' },
      },
    },
  },
  {
    name: 'report_feed',
    description: 'Report a feed for abuse or spam',
    inputSchema: {
      type: 'object',
      properties: {
        feed_id: { type: 'string', description: 'Feed ID' },
        reason: { type: 'string', description: 'Reason for report' },
      },
      required: ['feed_id', 'reason'],
    },
  },
  {
    name: 'check_feed_health',
    description: 'Check the health status of a feed (healthy/stale/failing/dead/revived)',
    inputSchema: {
      type: 'object',
      properties: {
        feed_id_or_url: { type: 'string', description: 'Feed ID or URL' },
      },
      required: ['feed_id_or_url'],
    },
  },
  {
    name: 'resurrect_feed',
    description: 'Attempt to resurrect a dead or failing feed using multiple strategies',
    inputSchema: {
      type: 'object',
      properties: {
        feed_id_or_url: { type: 'string', description: 'Feed ID or URL' },
      },
      required: ['feed_id_or_url'],
    },
  },
];

/**
 * Handle MCP tool call
 */
async function handleToolCall(toolName: string, args: any, userId: string): Promise<any> {
  switch (toolName) {
    case 'search_catalog':
      return await handleSearchCatalog(args.topic, args.lang, args.limit || 20);
    case 'discover_feeds':
      return await handleDiscoverFeeds(args.url, userId);
    case 'submit_feed':
      return await handleSubmitFeed(args.url, args.topics || [], userId);
    case 'subscribe':
      return await handleSubscribe(args.feed_id_or_url, userId);
    case 'unsubscribe':
      return await handleUnsubscribe(args.feed_id_or_url, userId);
    case 'list_subscriptions':
      return await handleListSubscriptions(userId);
    case 'set_interests':
      return await handleSetInterests(userId, args.keywords);
    case 'get_interests':
      return await handleGetInterests(userId);
    case 'get_digest':
      return await handleGetDigest(userId, {
        since: args.since,
        limit: args.limit || 20,
        budget_tokens: args.budget_tokens || 2000,
      });
    case 'report_feed':
      return await handleReportFeed(args.feed_id, args.reason, userId);
    case 'check_feed_health':
      return await handleCheckFeedHealth(args.feed_id_or_url, userId);
    case 'resurrect_feed':
      return await handleResurrectFeed(args.feed_id_or_url, userId);
    default:
      throw new Error(`Unknown tool: ${toolName}`);
  }
}

/**
 * Handle MCP endpoint
 */
async function handleMCP(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  // Extract API key from Authorization header
  const authHeader = event.headers.authorization || event.headers.Authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      statusCode: 401,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Missing or invalid Authorization header' }),
    };
  }

  const apiKey = authHeader.substring(7);
  const userId = await authenticate(apiKey);

  if (!userId) {
    return {
      statusCode: 401,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Invalid API key' }),
    };
  }

  const body = event.body ? JSON.parse(event.body) : {};

  try {
    // Handle JSON-RPC methods
    if (body.method === 'tools/list') {
      return {
        statusCode: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: body.id,
          result: { tools: MCP_TOOLS },
        }),
      };
    }

    if (body.method === 'tools/call') {
      const { name, arguments: args } = body.params || {};
      const result = await handleToolCall(name, args || {}, userId);

      return {
        statusCode: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: body.id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(result, null, 2),
              },
            ],
          },
        }),
      };
    }

    if (body.method === 'initialize') {
      return {
        statusCode: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: body.id,
          result: {
            protocolVersion: '2024-11-05',
            capabilities: { tools: {} },
            serverInfo: {
              name: 'rsspresso',
              version: '1.0.0',
            },
          },
        }),
      };
    }

    throw new Error(`Unknown method: ${body.method}`);
  } catch (error: any) {
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: body.id || null,
        error: { code: -32603, message: error.message },
      }),
    };
  }
}

/**
 * Handle key generation (POST /v1/keys)
 */
async function handleKeyGeneration(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  // Rate limiting by IP (simplified - should use DynamoDB or cache)
  // For now, just create user

  try {
    const { userId, apiKey } = await createUser();

    return {
      statusCode: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        key: apiKey,
        message: 'API key generated. Store it safely - it will not be shown again.',
      }),
    };
  } catch (error: any) {
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: error.message }),
    };
  }
}

/**
 * Lambda handler
 */
export async function handler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  console.log('Event:', JSON.stringify(event, null, 2));

  const path = event.requestContext.http.path;
  const method = event.requestContext.http.method;

  // Handle CORS preflight
  if (method === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: CORS_HEADERS,
      body: '',
    };
  }

  try {
    // Route requests
    if (path === '/mcp' && method === 'POST') {
      return handleMCP(event);
    }

    if (path === '/v1/keys' && method === 'POST') {
      return handleKeyGeneration(event);
    }

    if (path === '/v1/catalog' && method === 'GET') {
      const query = event.queryStringParameters || {};
      const result = await handleCatalogAPI({
        topic: query.topic,
        lang: query.lang,
        limit: query.limit ? parseInt(query.limit) : undefined,
        offset: query.offset,
      });

      return {
        statusCode: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=300', // 5 minutes
        },
        body: JSON.stringify(result),
      };
    }

    if (path === '/v1/graveyard' && method === 'GET') {
      const query = event.queryStringParameters || {};
      const result = await handleGraveyardAPI({
        limit: query.limit ? parseInt(query.limit) : undefined,
        offset: query.offset,
      });

      return {
        statusCode: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=600', // 10 minutes
        },
        body: JSON.stringify(result),
      };
    }

    if (path === '/v1/chat' && method === 'POST') {
      const body = event.body ? JSON.parse(event.body) : {};
      const ipAddress = event.requestContext.http.sourceIp || 'unknown';
      
      const result = await handleChat(body, ipAddress);

      return {
        statusCode: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(result),
      };
    }

    // Not found
    return {
      statusCode: 404,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Not found' }),
    };
  } catch (error: any) {
    console.error('Error:', error);

    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Internal server error' }),
    };
  }
}
