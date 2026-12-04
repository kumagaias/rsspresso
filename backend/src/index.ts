import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { createHash } from 'node:crypto';
import { issueApiKeyForUser } from './lib/auth.js';
import {
  consumeRateLimit,
  RateLimitStoreUnavailableError,
} from './lib/rateLimit.js';
import {
  getClientIp,
  HttpError,
  jsonResponse,
  originIsAllowed,
  parseJsonBody,
  preflightResponse,
} from './lib/http.js';
import { handleChat } from './handlers/chat.js';
import { readChatProgress, saveChatProgress, validProgressId } from './lib/chat-progress.js';
import { handleMcp } from './handlers/mcp.js';
import { mcpOAuthSettings, mcpProtectedResourceMetadata } from './lib/mcp-oauth-config.js';
import { FeedInputError, handlePublicAddFeed } from './handlers/discover.js';
import { handleCatalogAPI, handleGraveyardAPI } from './handlers/catalog.js';
import { countCatalog } from './handlers/catalog-count.js';
import { ChatAiUnavailableError } from './lib/chat-ai.js';
import { publicCognitoConfig, requireCognitoUser } from './lib/cognito.js';
import { ApiKeyRotationConflictError, getUserProfile } from './lib/dynamodb.js';
import { emailRateIdentity, InvalidEmailCodeError, normalizeEmail, sendVerificationCode, verifyEmailAndIssue } from './lib/email-token.js';
import { decryptUserToken } from './lib/token-vault.js';
import { tokenEncryptionKey, canonicalCognitoEmail, signUpWithEmail, confirmEmailSignUp, resendEmailSignUp, startEmailSignIn, verifyEmailSignIn, startCustomEmailSignIn, completeCustomEmailSignIn, InvalidLoginProofError, LoginChallengePendingError } from './lib/cognito-broker.js';

const HOUR_MS = 60 * 60 * 1000;

class RateLimitExceededError extends Error {
  constructor(
    public readonly scope: string,
    public readonly limit: number,
    public readonly resetAt: number
  ) {
    super('Rate limit exceeded');
    this.name = 'RateLimitExceededError';
  }
}

export async function handler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  const path = event.rawPath || event.requestContext.http.path;
  const method = event.requestContext.http.method.toUpperCase();

  if (!originIsAllowed(event)) return jsonResponse(event, 403, { error: 'Origin not allowed' });
  if (method === 'OPTIONS') return preflightResponse(event);

  try {
    if ((path === '/.well-known/oauth-protected-resource' || path === '/.well-known/oauth-protected-resource/mcp') && method === 'GET') {
      const settings = mcpOAuthSettings();
      if (!settings) throw new HttpError('Not found', 404);
      return jsonResponse(event, 200, mcpProtectedResourceMetadata(settings));
    }
    if (path === '/mcp' && method === 'POST') return await handleMcp(event);
    if (path === '/mcp' && method === 'GET') return jsonResponse(event, 405, { error: 'Streaming not supported' }, { Allow: 'POST' });

    if (path === '/v1/auth/config' && method === 'GET') {
      return jsonResponse(event, 200, {
        ...publicCognitoConfig(),
        emailTokenEnabled: process.env.EMAIL_TOKEN_ENABLED === 'true',
        magicLoginEnabled: process.env.MAGIC_LOGIN_ENABLED === 'true' && process.env.COGNITO_BROKER_ENABLED === 'true',
      }, { 'Cache-Control': 'no-store' });
    }

    if (path === '/v1/auth/magic' && method === 'POST') {
      if (process.env.MAGIC_LOGIN_ENABLED !== 'true' || process.env.COGNITO_BROKER_ENABLED !== 'true') throw new HttpError('Not found', 404);
      const body = parseJsonBody(event, 4096);
      const action = requiredString(body.action, 16);
      if (action === 'begin') {
        assertAllowedKeys(body, ['action', 'email']);
        const normalized = normalizeEmail(body.email);
        if (!normalized) throw new HttpError('Invalid request', 400);
        const email = canonicalCognitoEmail(normalized);
        await applyRateLimit(event, 'magic_begin_ip', 10);
        await applyScopedRateLimit('magic_begin_total', 'all', 100);
        await applyScopedRateLimit('magic_begin_email', emailRateIdentity(email), 3);
        return jsonResponse(event, 200, { challengeId: await startCustomEmailSignIn(email) }, { 'Cache-Control': 'no-store' });
      }
      if (action === 'verify') {
        assertAllowedKeys(body, ['action', 'challengeId', 'kind', 'proof']);
        const id = requiredString(body.challengeId, 36);
        const kind = requiredString(body.kind, 4);
        const proof = requiredString(body.proof, 43);
        if (!/^[0-9a-f-]{36}$/i.test(id) || (kind !== 'code' && kind !== 'link') || (kind === 'code' ? !/^\d{8}$/.test(proof) : !/^[A-Za-z0-9_-]{43}$/.test(proof))) throw new HttpError('Invalid request', 400);
        await applyRateLimit(event, 'magic_verify_ip', 20);
        await applyScopedRateLimit('magic_verify_total', 'all', 300);
        await applyScopedRateLimit('magic_verify_challenge', id, 10);
        return jsonResponse(event, 200, await completeCustomEmailSignIn(id, kind, proof), { 'Cache-Control': 'no-store' });
      }
      throw new HttpError('Invalid request', 400);
    }

    if (path === '/v1/auth/email' && method === 'POST') {
      if (process.env.COGNITO_BROKER_ENABLED !== 'true') throw new HttpError('Not found', 404);
      const body = parseJsonBody(event, 4096);
      assertAllowedKeys(body, ['action', 'email', 'code', 'session']);
      const normalizedEmail = normalizeEmail(body.email);
      if (!normalizedEmail) throw new HttpError('Invalid request', 400);
      const email = canonicalCognitoEmail(normalizedEmail);
      const action = requiredString(body.action, 16);
      if (!['signup', 'confirm', 'resend', 'begin', 'verify'].includes(action)) throw new HttpError('Invalid request', 400);
      assertAllowedKeys(body, action === 'verify' ? ['action', 'email', 'code', 'session'] : action === 'confirm' ? ['action', 'email', 'code'] : ['action', 'email']);
      const needsCode = action === 'confirm' || action === 'verify';
      const code = needsCode ? requiredString(body.code, 8) : '';
      if (needsCode && !/^\d{6,8}$/.test(code)) throw new HttpError('Invalid request', 400);
      const session = action === 'verify' ? requiredString(body.session, 2048) : '';
      await applyRateLimit(event, `cognito_${action}_ip`, needsCode ? 20 : 10);
      await applyScopedRateLimit(`cognito_${action}_total`, 'all', needsCode ? 300 : 100);
      await applyScopedRateLimit(`cognito_${action}_email`, emailRateIdentity(email), needsCode ? 10 : 3);
      if (action === 'signup') { await signUpWithEmail(email); return jsonResponse(event, 202, { ok: true }, { 'Cache-Control': 'no-store' }); }
      if (action === 'confirm') { await confirmEmailSignUp(email, code); return jsonResponse(event, 200, { ok: true }, { 'Cache-Control': 'no-store' }); }
      if (action === 'resend') { await resendEmailSignUp(email); return jsonResponse(event, 200, { ok: true }, { 'Cache-Control': 'no-store' }); }
      if (action === 'begin') return jsonResponse(event, 200, { session: await startEmailSignIn(email) }, { 'Cache-Control': 'no-store' });
      return jsonResponse(event, 200, await verifyEmailSignIn(email, code, session), { 'Cache-Control': 'no-store' });
    }

    if (path === '/v1/keys' && (method === 'GET' || method === 'POST')) {
      if (process.env.EMAIL_TOKEN_ENABLED === 'true') throw new HttpError('Not found', 404);
      const userId = await requireCognitoUser(event);
      if (method === 'GET') {
        await applyRateLimit(event, 'keyread_ip', 60);
        await applyScopedRateLimit('keyread_user', userId, 30);
        const profile = await getUserProfile(userId, true);
        const key = profile?.encryptedApiKey ? decryptUserToken(profile.encryptedApiKey, userId, await tokenEncryptionKey()) : null;
        if (key && createHash('sha256').update(key).digest('hex') !== profile?.apiKeyId) throw new Error('Token record mismatch');
        return jsonResponse(event, 200, {
          hasKey: Boolean(profile?.apiKeyId),
          issuedAt: profile?.apiKeyIssuedAt || null,
          key,
        }, { 'Cache-Control': 'no-store' });
      }

      await applyRateLimit(event, 'keygen_ip', 10);
      await applyScopedRateLimit('keygen_user', userId, 3);
      const { apiKey, issuedAt } = await issueApiKeyForUser(userId);
      return jsonResponse(event, 201, {
        key: apiKey,
        issuedAt,
        message: 'New token issued. The previous token has been revoked.',
      }, { 'Cache-Control': 'no-store' });
    }

    if ((path === '/v1/token/email/request' || path === '/v1/token/email/verify') && method === 'POST') {
      if (process.env.EMAIL_TOKEN_ENABLED !== 'true') throw new HttpError('Not found', 404);
      const body = parseJsonBody(event, 2048);
      assertAllowedKeys(body, path.endsWith('/request') ? ['email', 'language'] : ['email', 'language', 'code', 'challengeId', 'replace']);
      const email = normalizeEmail(body.email);
      if (!email) throw new HttpError('Invalid email address', 400);
      const language = body.language === undefined ? 'en' : languageValue(body.language);
      if (path.endsWith('/request')) {
        await applyRateLimit(event, 'email_code_ip', 10);
        await applyScopedRateLimit('email_code_total', 'all', 100);
        await applyScopedRateLimit('email_code_address', emailRateIdentity(email), 3);
        const challengeId = await sendVerificationCode(email, language);
        return jsonResponse(event, 202, { message: 'If eligible, a verification code will be sent.', challengeId });
      }
      const code = requiredString(body.code, 8);
      const challengeId = requiredString(body.challengeId, 36);
      if (!/^\d{8}$/.test(code) || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(challengeId) || (body.replace !== undefined && typeof body.replace !== 'boolean')) throw new HttpError('Invalid verification request', 400);
      await applyRateLimit(event, 'email_verify_ip', 20);
      await applyScopedRateLimit('email_verify_total', 'all', 60);
      await applyScopedRateLimit('email_verify_address', emailRateIdentity(email), 10);
      return jsonResponse(event, 200, await verifyEmailAndIssue(email, code, challengeId, body.replace === true));
    }

    if (path === '/v1/catalog' && method === 'GET') {
      const query = event.queryStringParameters || {};
      const topic = query.topic?.trim();
      if (topic && topic.length > 80) throw new HttpError('Topic is too long', 400);
      const lang = query.lang;
      if (lang && !['en', 'ja'].includes(lang)) throw new HttpError('Unsupported language', 400);
      const status = query.status;
      if (status && !['active', 'inactive', 'all'].includes(status)) throw new HttpError('Unsupported status', 400);
      const result = await handleCatalogAPI({
        topic,
        lang,
        limit: parseLimit(query.limit, 100),
        offset: query.offset,
        status: status as 'active' | 'inactive' | 'all' | undefined,
      });
      return jsonResponse(event, 200, result, { 'Cache-Control': 'public, max-age=300' });
    }

    if (path === '/v1/catalog/count' && method === 'GET') {
      const query = event.queryStringParameters || {};
      const topic = query.topic?.trim();
      if (topic && topic.length > 80) throw new HttpError('Topic is too long', 400);
      if (query.lang && !['en', 'ja'].includes(query.lang)) throw new HttpError('Unsupported language', 400);
      const status = query.status || 'active';
      if (!['active', 'inactive', 'all'].includes(status)) throw new HttpError('Unsupported status', 400);
      await applyRateLimit(event, 'catalog_count_ip', 60);
      await applyScopedRateLimit('catalog_count_total', 'all', 1000);
      const count = await countCatalog(topic, query.lang, status as 'active' | 'inactive' | 'all');
      return jsonResponse(event, 200, { count }, { 'Cache-Control': 'no-store' });
    }

    if (path === '/v1/graveyard' && method === 'GET') {
      const query = event.queryStringParameters || {};
      const result = await handleGraveyardAPI({
        limit: parseLimit(query.limit, 100),
        offset: query.offset,
      });
      return jsonResponse(event, 200, result, { 'Cache-Control': 'public, max-age=600' });
    }

    if (path === '/v1/chat/progress' && method === 'GET') {
      const id = event.queryStringParameters?.id;
      if (!validProgressId(id)) throw new HttpError('Invalid progress ID', 400);
      await applyRateLimit(event, 'chat_progress', 400);
      const stage = await readChatProgress(id);
      return jsonResponse(event, 200, { stage }, { 'Cache-Control': 'no-store' });
    }

    if (path === '/v1/chat' && method === 'POST') {
      const body = parseJsonBody(event, 4 * 1024);
      assertAllowedKeys(body, ['message', 'language', 'timeZone', 'progressId']);
      if (body.progressId !== undefined && !validProgressId(body.progressId)) throw new HttpError('Invalid progress ID', 400);
      const progressId = body.progressId as string | undefined;
      const message = requiredString(body.message, 1000);
      const language = body.language === undefined ? inferLanguage(message) : languageValue(body.language);
      const timeZone = body.timeZone === undefined ? 'UTC' : requiredString(body.timeZone, 64);
      try { new Intl.DateTimeFormat('en', { timeZone }); } catch { throw new HttpError('Invalid time zone', 400); }
      await applyRateLimit(event, 'chat', 10);
      await applyScopedRateLimit('chat_total', 'all', 1000);
      const report = async (stage: Parameters<typeof saveChatProgress>[1]) => {
        if (progressId) await saveChatProgress(progressId, stage).catch(() => {});
      };
      return jsonResponse(event, 200, await handleChat(message, language, timeZone, report));
    }

    if (path === '/v1/feeds' && method === 'POST') {
      const body = parseJsonBody(event, 4 * 1024);
      assertAllowedKeys(body, ['url', 'topics']);
      const url = httpUrl(body.url);
      const topics = freeFormStrings(body.topics, 5, 80);
      await applyRateLimit(event, 'feed_add', 10);
      await applyScopedRateLimit('feed_add_total', 'all', 1000);
      return jsonResponse(event, 201, await handlePublicAddFeed(url, topics));
    }

    return jsonResponse(event, 404, { error: 'Not found' });
  } catch (error) {
    if (error instanceof ApiKeyRotationConflictError) return jsonResponse(event, 409, { error: 'Token changed during issuance. Reload and try again.' });
    if (error instanceof InvalidEmailCodeError) return jsonResponse(event, 400, { error: 'Invalid or expired verification code.' });
    if (error instanceof InvalidLoginProofError) return jsonResponse(event, 400, { error: 'Invalid or expired sign-in code or link.' }, { 'Cache-Control': 'no-store' });
    if (error instanceof LoginChallengePendingError) return jsonResponse(event, 409, { error: 'Sign-in is not ready. Please retry.' }, { 'Cache-Control': 'no-store', 'Retry-After': '1' });
    if (error instanceof HttpError) return jsonResponse(event, error.statusCode, { error: error.message });
    if (error instanceof FeedInputError) return jsonResponse(event, 422, { error: error.message });
    if (error instanceof ChatAiUnavailableError || error instanceof RateLimitStoreUnavailableError) {
      return jsonResponse(event, 503, { error: 'Service temporarily unavailable. Please retry shortly.' });
    }

    if (error instanceof RateLimitExceededError) {
      return rateLimitedResponse(event, error.scope, error.limit, error.resetAt);
    }
    console.error(JSON.stringify({
      requestId: event.requestContext.requestId,
      path,
      method,
      stage: 'api_request_failed',
      errorType: error instanceof Error ? error.name : 'UnknownError',
    }));
    return jsonResponse(event, 500, { error: 'Internal server error' });
  }
}

async function applyRateLimit(
  event: APIGatewayProxyEventV2,
  scope: string,
  limit: number
): Promise<void> {
  await applyScopedRateLimit(scope, getClientIp(event), limit);
}

async function applyScopedRateLimit(scope: string, identity: string, limit: number): Promise<void> {
  const result = await consumeRateLimit(scope, identity, limit, HOUR_MS);
  if (!result.allowed) throw new RateLimitExceededError(scope, limit, result.resetAt);
}

function rateLimitedResponse(
  event: APIGatewayProxyEventV2,
  scope: string,
  limit: number,
  resetAt: number
): APIGatewayProxyResultV2 {
  const retryAfter = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
  return jsonResponse(event, 429, {
    error: scope === 'chat'
      ? 'Chat limit reached. Please try again later.'
      : 'Request limit reached. Please try again later.',
  }, {
    'X-RateLimit-Limit': String(limit),
    'X-RateLimit-Remaining': '0',
    'X-RateLimit-Reset': String(Math.floor(resetAt / 1000)),
    'Retry-After': String(retryAfter),
  });
}

function parseLimit(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  if (!/^\d{1,3}$/.test(value)) throw new HttpError('Invalid limit', 400);
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new HttpError('Invalid limit', 400);
  return limit;
}

function requiredString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new HttpError('Invalid string value', 400);
  }
  return value.trim();
}

function languageValue(value: unknown): 'en' | 'ja' {
  if (value !== 'en' && value !== 'ja') throw new HttpError('Unsupported language', 400);
  return value;
}

function inferLanguage(message: string): 'en' | 'ja' {
  const withoutUrls = message.replace(/https?:\/\/[^\s]+/gi, ' ');
  return /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(withoutUrls) ? 'ja' : 'en';
}

function httpUrl(value: unknown): string {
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

function freeFormStrings(value: unknown, maxItems: number, maxLength: number): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > maxItems) throw new HttpError('Invalid topics', 400);
  return value.map(topic => requiredString(topic, maxLength));
}

function assertAllowedKeys(body: Record<string, unknown>, allowed: string[]): void {
  if (Object.keys(body).some(key => !allowed.includes(key))) {
    throw new HttpError('Unexpected request field', 400);
  }
}
