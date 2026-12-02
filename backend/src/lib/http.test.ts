import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { HttpError, jsonResponse, originIsAllowed, parseJsonBody } from './http.js';

function event(headers: Record<string, string>, body = '{}'): APIGatewayProxyEventV2 {
  return { headers, body, isBase64Encoded: false } as APIGatewayProxyEventV2;
}

describe('HTTP boundaries', () => {
  it('allows only configured browser origins', () => {
    expect(originIsAllowed(event({ origin: 'https://rsspresso.kumagaias.com' }))).toBe(true);
    expect(originIsAllowed(event({ origin: 'https://rsspresso.kumagaias.com.evil.example' }))).toBe(false);
    const response = jsonResponse(event({ origin: 'https://evil.example' }), 200, {}) as { headers: Record<string, string> };
    expect(response.headers['Access-Control-Allow-Origin']).toBeUndefined();
  });

  it('rejects oversized, malformed and non-object JSON', () => {
    const headers = { 'content-type': 'application/json' };
    expect(() => parseJsonBody(event(headers, '{"x":"long"}'), 4)).toThrow(HttpError);
    expect(() => parseJsonBody(event(headers, '{'), 100)).toThrow(HttpError);
    expect(() => parseJsonBody(event(headers, '[]'), 100)).toThrow(HttpError);
    expect(parseJsonBody(event(headers, '{"message":"ok"}'), 100)).toEqual({ message: 'ok' });
  });
});
