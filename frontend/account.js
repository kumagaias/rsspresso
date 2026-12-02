const accountLanguage = (navigator.language || 'en').toLowerCase().startsWith('ja') ? 'ja' : 'en';
const messages = {
  en: {
    title: 'Your rsspresso access',
    description: 'Sign in with Google to issue and manage your MCP API token.',
    loading: 'Checking sign-in…',
    signInHeading: 'Sign in to continue',
    signInDescription: 'Your account keeps token issuance tied to one Google identity.',
    signIn: 'Continue with Google',
    tokenHeading: 'MCP API token',
    signOut: 'Sign out',
    tokenWarning: 'Anyone holding this Bearer token can use your MCP account. Treat it like a password. A new token replaces the previous one and is shown only once; save it in a password manager because it cannot be viewed again.',
    issueToken: 'Issue API token',
    rotateToken: 'Rotate API token',
    newTokenHeading: 'Your new token',
    copyTokenPrompt: 'Copy and save this token now. Leaving this page hides it permanently.',
    copyToken: 'Copy token',
    kiroHeading: 'Kiro MCP settings',
    copyConfig: 'Copy Kiro config',
    notConfigured: 'Google sign-in is not configured yet. Please try again later.',
    connected: 'Google account connected.',
    noToken: 'No API token has been issued for this account.',
    tokenIssued: 'Token issued {date}. The token itself cannot be retrieved.',
    rotateConfirm: 'Rotating your token immediately revokes the current one. Continue?',
    issuing: 'Issuing your token…',
    issued: 'New token issued. Copy it now; it will not be shown again.',
    copied: 'Copied to clipboard.',
    copyFailed: 'Could not copy. Select and copy the text manually.',
    signInRequired: 'Your sign-in expired. Please sign in again.',
    throttled: 'Token limit reached. Please try again later.',
    conflict: 'Your token changed in another request. Reload this page before trying again.',
    unavailable: 'The service is temporarily unavailable. Please try again shortly.',
    genericError: 'Something went wrong. Please try again.',
    authError: 'Google sign-in could not be completed. Please try again.',
  },
  ja: {
    title: 'rsspresso アカウント',
    description: 'Googleでログインして、MCP APIトークンを発行・管理します。',
    loading: 'ログイン状態を確認しています…',
    signInHeading: 'ログインして続ける',
    signInDescription: 'Googleアカウントに紐づけてAPIトークンを発行します。',
    signIn: 'Googleでログイン',
    tokenHeading: 'MCP APIトークン',
    signOut: 'ログアウト',
    tokenWarning: 'Bearerトークンを持つ人は、あなたのMCPアカウントとして操作できます。パスワードのように管理してください。新しいトークンを発行すると前のトークンは無効になり、新しいトークンは一度だけ表示されます。パスワードマネージャーなどに保存してください。',
    issueToken: 'APIトークンを発行',
    rotateToken: 'APIトークンを再発行',
    newTokenHeading: '新しいトークン',
    copyTokenPrompt: '今すぐコピーして保存してください。このページを離れると再表示できません。',
    copyToken: 'トークンをコピー',
    kiroHeading: 'Kiro MCP設定',
    copyConfig: 'Kiro設定をコピー',
    notConfigured: 'Googleログインはまだ設定されていません。時間をおいて再度お試しください。',
    connected: 'Googleアカウントでログインしています。',
    noToken: 'このアカウントのAPIトークンはまだ発行されていません。',
    tokenIssued: '{date} に発行済みです。トークン自体は再表示できません。',
    rotateConfirm: '再発行すると現在のトークンはすぐに無効になります。続けますか？',
    issuing: 'トークンを発行しています…',
    issued: '新しいトークンを発行しました。再表示できないため、今すぐコピーしてください。',
    copied: 'クリップボードにコピーしました。',
    copyFailed: 'コピーできませんでした。テキストを選択して手動でコピーしてください。',
    signInRequired: 'ログインの有効期限が切れました。もう一度ログインしてください。',
    throttled: 'トークン発行回数の上限に達しました。時間をおいて再度お試しください。',
    conflict: '別のリクエストでトークンが変更されました。ページを再読み込みしてから再度お試しください。',
    unavailable: 'サービスを一時的に利用できません。少し待ってから再度お試しください。',
    genericError: 'エラーが発生しました。もう一度お試しください。',
    authError: 'Googleログインを完了できませんでした。もう一度お試しください。',
  },
};

const t = (key) => messages[accountLanguage][key] || messages.en[key] || key;
const sessionKeys = ['rsspresso.accessToken', 'rsspresso.refreshToken', 'rsspresso.accessExpiresAt', 'rsspresso.oauthState', 'rsspresso.pkceVerifier'];
const statusElement = document.getElementById('account-status');
const loginView = document.getElementById('login-view');
const accountView = document.getElementById('authenticated-view');
const tokenStatus = document.getElementById('token-status');
const issueButton = document.getElementById('issue-token');
const tokenResult = document.getElementById('token-result');
const apiToken = document.getElementById('api-token');
const kiroConfigPanel = document.getElementById('kiro-config-panel');
let cognitoConfig;
let hasExistingToken = false;

document.documentElement.lang = accountLanguage;
document.querySelectorAll('[data-i18n]').forEach((element) => {
  element.textContent = t(element.dataset.i18n);
});

document.getElementById('google-sign-in').addEventListener('click', beginGoogleSignIn);
document.getElementById('sign-out').addEventListener('click', signOut);
issueButton.addEventListener('click', issueToken);
document.getElementById('copy-token').addEventListener('click', () => copyText(apiToken.textContent));
document.getElementById('copy-account-config').addEventListener('click', () => {
  copyText(document.getElementById('account-kiro-config').textContent);
});
window.addEventListener('pagehide', clearRevealedToken);

initializeAccount();

async function initializeAccount() {
  try {
    const response = await fetch('/v1/auth/config', { cache: 'no-store' });
    cognitoConfig = await response.json();
    if (!response.ok || !cognitoConfig.enabled) {
      statusElement.textContent = t('notConfigured');
      return;
    }

    await consumeOAuthCallback();
    const accessToken = await getAccessToken();
    if (!accessToken) {
      showLogin();
      return;
    }

    await loadAccountState();
  } catch (error) {
    if (error instanceof ApiError && error.status === 503) {
      statusElement.textContent = t('notConfigured');
      return;
    }
    clearSession();
    showLogin(error instanceof OAuthError ? t('authError') : t('signInRequired'));
  }
}

async function beginGoogleSignIn() {
  try {
    const verifier = randomBase64Url(32);
    const state = randomBase64Url(24);
    sessionStorage.setItem('rsspresso.pkceVerifier', verifier);
    sessionStorage.setItem('rsspresso.oauthState', state);
    const challenge = await sha256Base64Url(verifier);
    const authorize = new URL('/oauth2/authorize', cognitoConfig.domain);
    authorize.search = new URLSearchParams({
      client_id: cognitoConfig.clientId,
      response_type: 'code',
      scope: 'openid email profile',
      redirect_uri: cognitoConfig.callbackUrl,
      identity_provider: 'Google',
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    }).toString();
    window.location.assign(authorize.href);
  } catch {
    showLogin(t('authError'));
  }
}

async function consumeOAuthCallback() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const returnedState = params.get('state');
  if (!code && !params.has('error')) return;

  const expectedState = sessionStorage.getItem('rsspresso.oauthState');
  const verifier = sessionStorage.getItem('rsspresso.pkceVerifier');
  sessionStorage.removeItem('rsspresso.oauthState');
  sessionStorage.removeItem('rsspresso.pkceVerifier');
  window.history.replaceState(null, '', window.location.pathname);

  if (params.has('error') || !code || !expectedState || returnedState !== expectedState || !verifier) {
    throw new OAuthError();
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: cognitoConfig.clientId,
    code,
    redirect_uri: cognitoConfig.callbackUrl,
    code_verifier: verifier,
  });
  const response = await fetch(new URL('/oauth2/token', cognitoConfig.domain), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const tokens = await response.json().catch(() => ({}));
  if (!response.ok || !tokens.access_token) throw new OAuthError();
  saveTokens(tokens);
}

async function loadAccountState() {
  const data = await keyRequest('GET');
  hasExistingToken = data.hasKey === true;
  accountView.hidden = false;
  loginView.hidden = true;
  statusElement.textContent = t('connected');
  tokenStatus.textContent = hasExistingToken
    ? t('tokenIssued').replace('{date}', formatDate(data.issuedAt))
    : t('noToken');
  issueButton.textContent = t(hasExistingToken ? 'rotateToken' : 'issueToken');
}

async function issueToken() {
  if (hasExistingToken && !window.confirm(t('rotateConfirm'))) return;
  issueButton.disabled = true;
  statusElement.textContent = t('issuing');
  tokenResult.hidden = true;

  try {
    const data = await keyRequest('POST');
    if (typeof data.key !== 'string' || !data.key) throw new Error('Missing token');
    hasExistingToken = true;
    apiToken.textContent = data.key;
    document.getElementById('account-kiro-config').textContent = JSON.stringify({
      mcpServers: {
        rsspresso: {
          url: 'https://api.rsspresso.kumagaias.com/mcp',
          headers: { Authorization: `Bearer ${data.key}` },
        },
      },
    }, null, 2);
    tokenResult.hidden = false;
    kiroConfigPanel.hidden = false;
    tokenStatus.textContent = t('tokenIssued').replace('{date}', formatDate(data.issuedAt));
    issueButton.textContent = t('rotateToken');
    statusElement.textContent = t('issued');
  } catch (error) {
    statusElement.textContent = messageForError(error);
  } finally {
    issueButton.disabled = false;
  }
}

async function keyRequest(method) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const accessToken = await getAccessToken(attempt > 0);
    if (!accessToken) throw new ApiError(401);
    const response = await fetch('/v1/keys', {
      method,
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 && attempt === 0 && sessionStorage.getItem('rsspresso.refreshToken')) continue;
    if (!response.ok) throw new ApiError(response.status);
    return data;
  }
  throw new ApiError(401);
}

async function getAccessToken(forceRefresh = false) {
  const accessToken = sessionStorage.getItem('rsspresso.accessToken');
  const expiresAt = Number(sessionStorage.getItem('rsspresso.accessExpiresAt') || 0);
  if (!forceRefresh && accessToken && expiresAt > Date.now() + 20_000) return accessToken;
  const refreshToken = sessionStorage.getItem('rsspresso.refreshToken');
  if (!refreshToken) return forceRefresh ? null : accessToken;

  const response = await fetch(new URL('/oauth2/token', cognitoConfig.domain), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: cognitoConfig.clientId,
      refresh_token: refreshToken,
    }),
  });
  const tokens = await response.json().catch(() => ({}));
  if (!response.ok || !tokens.access_token) {
    clearSession();
    return null;
  }
  saveTokens(tokens);
  return tokens.access_token;
}

function saveTokens(tokens) {
  sessionStorage.setItem('rsspresso.accessToken', tokens.access_token);
  sessionStorage.setItem('rsspresso.accessExpiresAt', String(Date.now() + Number(tokens.expires_in || 3600) * 1000));
  if (tokens.refresh_token) sessionStorage.setItem('rsspresso.refreshToken', tokens.refresh_token);
}

function signOut() {
  clearSession();
  const logout = new URL('/logout', cognitoConfig.domain);
  logout.search = new URLSearchParams({
    client_id: cognitoConfig.clientId,
    logout_uri: cognitoConfig.logoutUrl,
  }).toString();
  window.location.assign(logout.href);
}

function showLogin(message = '') {
  accountView.hidden = true;
  loginView.hidden = false;
  statusElement.textContent = message;
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    statusElement.textContent = t('copied');
  } catch {
    statusElement.textContent = t('copyFailed');
  }
}

function messageForError(error) {
  if (error instanceof ApiError && error.status === 401) {
    clearSession();
    showLogin(t('signInRequired'));
    return t('signInRequired');
  }
  if (error instanceof ApiError && error.status === 429) return t('throttled');
  if (error instanceof ApiError && error.status === 409) return t('conflict');
  if (error instanceof ApiError && error.status === 503) return t('unavailable');
  return t('genericError');
}

function clearSession() {
  sessionKeys.forEach((key) => sessionStorage.removeItem(key));
}

function clearRevealedToken() {
  apiToken.textContent = '';
  document.getElementById('account-kiro-config').textContent = '';
  tokenResult.hidden = true;
  kiroConfigPanel.hidden = true;
}

function formatDate(timestamp) {
  if (!timestamp) return accountLanguage === 'ja' ? '発行日不明' : 'Date unknown';
  return new Date(timestamp).toLocaleString(accountLanguage === 'ja' ? 'ja-JP' : 'en-US', {
    year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

function randomBase64Url(length) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return encodeBase64Url(bytes);
}

async function sha256Base64Url(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return encodeBase64Url(new Uint8Array(digest));
}

function encodeBase64Url(bytes) {
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

class ApiError extends Error {
  constructor(status) {
    super('Account API request failed');
    this.status = status;
  }
}

class OAuthError extends Error {}
