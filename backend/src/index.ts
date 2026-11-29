/**
 * rsspresso Lambda Function
 * 
 * Handles:
 * - MCP Streamable HTTP endpoint (/mcp)
 * - Public APIs (/v1/*)
 */

import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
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

/**
 * CORS headers
 */
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

/**
 * Create MCP server instance
 */
function createMCPServer(userId: string): Server {
  const server = new Server(
    {
      name: 'rsspresso',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  // Define tools
  server.setRequestHandler('tools/list', async () => ({
    tools: [
      {
        name: 'search_catalog',
        description: 'Search the rsspresso feed catalog by topic and language. Call this BEFORE web search to find existing verified feeds.',
        inputSchema: {
          type: 'object',
          properties: {
            topic: { type: 'string', description: 'Topic to search (e.g., "programming", "rust", "ai")' },
            lang: { type: 'string', description: 'Language code (e.g., "en", "ja")' },
            limit: { type: 'number', description: 'Maximum results', default: 20 },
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
            topics: { type: 'array', items: { type: 'string' }, description: 'Topics (optional, auto-detected if empty)' },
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
        description: 'Get filtered unread articles matching your interests. Each article includes reason-why explanation. Respects token budget.',
        inputSchema: {
          type: 'object',
          properties: {
            since: { type: 'number', description: 'Unix timestamp to filter articles after (optional)' },
            limit: { type: 'number', description: 'Maximum articles', default: 20 },
            budget_tokens: { type: 'number', description: 'Token budget for response', default: 2000 },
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
    ],
  }));

  // Handle tool calls
  server.setRequestHandler('tools/call', async (request) => {
    const { name, arguments: args } = request.params as any;

    try {
      let result: any;

      switch (name) {
        case 'search_catalog':
          result = await handleSearchCatalog(args.topic, args.lang, args.limit);
          break;
        case 'discover_feeds':
          result = await handleDiscoverFeeds(args.url, userId);
          break;
        case 'submit_feed':
          result = await handleSubmitFeed(args.url, args.topics || [], userId);
          break;
        case 'subscribe':
          result = await handleSubscribe(args.feed_id_or_url, userId);
          break;
        case 'unsubscribe':
          result = await handleUnsubscribe(args.feed_id_or_url, userId);
          break;
        case 'list_subscriptions':
          result = await handleListSubscriptions(userId);
          break;
        case 'set_interests':
          result = await handleSetInterests(userId, args.keywords);
          break;
        case 'get_interests':
          result = await handleGetInterests(userId);
          break;
        case 'get_digest':
          result = await handleGetDigest(userId, {
            since: args.since,
            limit: args.limit,
            budget_tokens: args.budget_tokens,
          });
          break;
        case 'report_feed':
          result = await handleReportFeed(args.feed_id, args.reason, userId);
          break;
        default:
          throw new Error(`Unknown tool: ${name}`);
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: 'text',
            text: `Error: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  });

  return server;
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

  // Create MCP server for this user
  const server = createMCPServer(userId);

  // Handle SSE transport (Streamable HTTP)
  // This is a simplified implementation - full SSE would need streaming response
  const body = event.body ? JSON.parse(event.body) : {};

  try {
    // For simplicity, handle as regular JSON-RPC
    // Real SSE transport would use event streams
    // Manually route the request based on JSON-RPC method
    if (body.method === 'tools/list') {
      const tools = await server['_requestHandlers'].get('tools/list')?.(body);
      return {
        statusCode: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: body.id,
          result: tools,
        }),
      };
    } else if (body.method === 'tools/call') {
      const result = await server['_requestHandlers'].get('tools/call')?.(body);
      return {
        statusCode: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: body.id,
          result,
        }),
      };
    } else {
      throw new Error(`Unknown method: ${body.method}`);
    }
  } catch (error: any) {
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({ 
        jsonrpc: '2.0',
        id: body.id || null,
        error: { code: -32603, message: error.message }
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
