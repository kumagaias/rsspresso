/**
 * Chat Handler - Bedrock-powered chat interface
 * 
 * Public endpoint (no API key required) with rate limiting
 */

import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { BedrockRuntimeClient, InvokeModelCommand } from '@aws-sdk/client-bedrock-runtime';

const dynamodb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const bedrock = new BedrockRuntimeClient({ region: 'us-west-2' }); // Oregon region (Bedrock available)
const TABLE_NAME = process.env.DYNAMODB_TABLE || 'rsspresso-prd';

// Rate limit: 10 requests per IP per hour
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour

interface ChatRequest {
  message: string;
  conversation_id?: string;
}

interface ChatResponse {
  response: string;
  conversation_id: string;
  feeds?: any[];
  articles?: any[];
}

/**
 * Check rate limit for IP address
 */
async function checkRateLimit(ipAddress: string): Promise<boolean> {
  const now = Date.now();
  const windowStart = now - RATE_WINDOW_MS;
  
  const result = await dynamodb.send(new QueryCommand({
    TableName: TABLE_NAME,
    KeyConditionExpression: 'PK = :pk AND SK > :windowStart',
    ExpressionAttributeValues: {
      ':pk': `RATE_LIMIT#${ipAddress}`,
      ':windowStart': `TIMESTAMP#${windowStart}`,
    },
  }));
  
  const requestCount = result.Items?.length || 0;
  
  if (requestCount >= RATE_LIMIT) {
    return false; // Rate limit exceeded
  }
  
  // Record this request
  await dynamodb.send(new PutCommand({
    TableName: TABLE_NAME,
    Item: {
      PK: `RATE_LIMIT#${ipAddress}`,
      SK: `TIMESTAMP#${now}`,
      ttl: Math.floor((now + RATE_WINDOW_MS) / 1000), // Auto-delete after window
    },
  }));
  
  return true;
}

/**
 * Search catalog (helper)
 */
async function searchCatalog(topic: string, limit = 5): Promise<any[]> {
  const result = await dynamodb.send(new QueryCommand({
    TableName: TABLE_NAME,
    IndexName: 'GSI2-TopicIndex',
    KeyConditionExpression: 'TopicPK = :topicPK',
    ExpressionAttributeValues: {
      ':topicPK': `TOPIC#${topic.toLowerCase()}`,
    },
    Limit: limit,
  }));
  
  return result.Items || [];
}

/**
 * Call Bedrock Amazon Nova for chat
 */
async function callBedrock(userMessage: string, systemPrompt: string): Promise<string> {
  const payload = {
    messages: [
      {
        role: 'user',
        content: [
          {
            text: systemPrompt + '\n\n' + userMessage,
          },
        ],
      },
    ],
    inferenceConfig: {
      maxTokens: 512,
      temperature: 0.7,
    },
  };
  
  const command = new InvokeModelCommand({
    modelId: 'amazon.nova-micro-v1:0', // Amazon Nova Micro (free tier)
    contentType: 'application/json',
    accept: 'application/json',
    body: JSON.stringify(payload),
  });
  
  const response = await bedrock.send(command);
  const responseBody = JSON.parse(new TextDecoder().decode(response.body));
  
  return responseBody.output.message.content[0].text.trim();
}

/**
 * Process chat message with Bedrock
 */
export async function handleChat(body: ChatRequest, ipAddress: string): Promise<ChatResponse> {
  // Check rate limit
  const allowed = await checkRateLimit(ipAddress);
  if (!allowed) {
    throw new Error('Rate limit exceeded. Please try again later.');
  }
  
  const { message } = body;
  const conversationId = body.conversation_id || `conv_${Date.now()}`;
  
  // Determine intent
  const lowerMessage = message.toLowerCase();
  
  // System prompt
  const systemPrompt = `You are rsspresso, an AI assistant for RSS feed discovery and management.

Your capabilities:
- Search the RSS feed catalog by topic (programming, rust, javascript, python, ai, web, etc.)
- Discover RSS feeds from website URLs
- Provide information about RSS feeds and feed health

Guidelines:
- Be concise and helpful
- If asked to search feeds, extract the topic and search the catalog
- If given a URL, acknowledge it and suggest discovery
- Always provide actionable responses
- Keep responses under 150 words

Current user message: "${message}"

If this is a feed search query, respond with ONLY: SEARCH_CATALOG:<topic>
If this is a URL discovery query, respond with ONLY: DISCOVER_URL:<url>
Otherwise, respond conversationally.`;

  // Get Bedrock response
  const bedrockResponse = await callBedrock(message, systemPrompt);
  
  // Check for structured responses
  if (bedrockResponse.startsWith('SEARCH_CATALOG:')) {
    const topic = bedrockResponse.split(':')[1].trim();
    const feeds = await searchCatalog(topic, 5);
    
    return {
      response: `Found ${feeds.length} feeds about "${topic}":`,
      conversation_id: conversationId,
      feeds: feeds.map(f => ({
        title: f.title,
        url: f.url,
        description: f.description,
        topics: f.topics,
        language: f.language,
      })),
    };
  }
  
  if (bedrockResponse.startsWith('DISCOVER_URL:')) {
    const url = bedrockResponse.split(':')[1].trim();
    return {
      response: `To discover feeds from ${url}, I'll need to check the website. This feature is available through the MCP interface. Would you like to set up MCP access?`,
      conversation_id: conversationId,
    };
  }
  
  // Regular conversational response
  return {
    response: bedrockResponse,
    conversation_id: conversationId,
  };
}
