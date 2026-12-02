import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { isIP } from 'node:net';

const ALLOWED_ORIGINS = new Set([
  'https://rsspresso.kumagaias.com',
  'https://api.rsspresso.kumagaias.com',
]);

export class HttpError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function headerValue(
  headers: Record<string, string | undefined> | undefined,
  name: string
): string | undefined {
  const entry = Object.entries(headers || {}).find(([key]) => key.toLowerCase() === name.toLowerCase());
  return entry?.[1];
}

export function originIsAllowed(event: APIGatewayProxyEventV2): boolean {
  const origin = headerValue(event.headers, 'origin');
  return !origin || ALLOWED_ORIGINS.has(origin);
}

export function jsonResponse(
  event: APIGatewayProxyEventV2,
  statusCode: number,
  payload: unknown,
  extraHeaders: Record<string, string> = {}
): APIGatewayProxyResultV2 {
  const origin = headerValue(event.headers, 'origin');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Vary': 'Origin',
    ...extraHeaders,
  };

  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
  }

  return { statusCode, headers, body: JSON.stringify(payload) };
}

export function preflightResponse(event: APIGatewayProxyEventV2): APIGatewayProxyResultV2 {
  const origin = headerValue(event.headers, 'origin');
  if (!origin || !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(event, 403, { error: 'Origin not allowed' });
  }

  return {
    statusCode: 204,
    headers: {
      ...(jsonResponse(event, 204, {}) as { headers: Record<string, string> }).headers,
      'Access-Control-Max-Age': '600',
    },
    body: '',
  };
}

export function parseJsonBody(event: APIGatewayProxyEventV2, maxBytes: number): Record<string, unknown> {
  const contentType = headerValue(event.headers, 'content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json') {
    throw new HttpError('Content-Type must be application/json', 415);
  }
  if (!event.body) throw new HttpError('A JSON request body is required', 400);

  const bytes = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64')
    : Buffer.from(event.body, 'utf8');
  if (bytes.byteLength > maxBytes) throw new HttpError('Request body is too large', 413);

  let parsed: unknown;
  try {
    parsed = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new HttpError('Request body must be valid JSON', 400);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new HttpError('Request body must be a JSON object', 400);
  }
  return parsed as Record<string, unknown>;
}

export function getClientIp(event: APIGatewayProxyEventV2): string {
  const cloudFrontAddress = headerValue(event.headers, 'cloudfront-viewer-address');
  if (cloudFrontAddress) {
    const match = cloudFrontAddress.match(/^\[([^\]]+)\]:\d+$/) || cloudFrontAddress.match(/^([^:]+):\d+$/);
    const candidate = match?.[1];
    if (candidate && isIP(candidate)) return candidate;
  }

  const sourceIp = event.requestContext.http.sourceIp;
  return sourceIp && isIP(sourceIp) ? sourceIp : 'unknown';
}
