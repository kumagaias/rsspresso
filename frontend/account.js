/* Cognito email-code sign-in and owner-only MCP token management. */
(() => {
  const t = key => RsspressoI18n.t(key);
  const byId = id => document.getElementById(id);
  const status = byId('account-status');
  const emailForm = byId('email-form');
  const codeForm = byId('code-form');
  const loginView = byId('login-view');
  const accountView = byId('authenticated-view');
  const issueButton = byId('issue-token');
  const token = byId('api-token');
  let cognito;
  let magic;
  let magicEnabled = false;
  const link = /^#login=([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/i.exec(window.location.hash);
  if (window.location.hash.startsWith('#login=')) history.replaceState(null, '', window.location.pathname + window.location.search);
  let stage = '';
  let existing = false;
  let accessToken = '';
  let expiresAt = 0;
  let statusKey = 'accountLoading';

  function setStatus(key) { statusKey = key; status.textContent = t(key); }
  function resetToLogin() {
    accessToken = ''; expiresAt = 0; existing = false;
    stage = '';
    if (magic) magic.challengeId = '';
    if (cognito) { cognito.session = ''; cognito.username = ''; }
    token.textContent = ''; byId('account-kiro-config').textContent = '';
    accountView.hidden = true; loginView.hidden = false;
    emailForm.hidden = false; codeForm.hidden = true; byId('account-code').value = '';
  }
  function busy(form, active) {
    form.querySelectorAll('button, input').forEach(element => { element.disabled = active; });
  }
  function email() { return byId('account-email').value.trim(); }
  function requestCodeView(mode) {
    stage = mode; emailForm.hidden = true; codeForm.hidden = false;
    byId('account-code').value = ''; byId('account-code').focus(); setStatus('accountCodeSent');
  }
  async function start(register) {
    if (!emailForm.reportValidity()) return;
    busy(emailForm, true);
    try {
      if (register) { await cognito.signUp(email()); requestCodeView('signup'); }
      else { await (magicEnabled ? magic : cognito).begin(email()); requestCodeView('login'); }
    } catch { setStatus('accountUnavailable'); }
    finally { busy(emailForm, false); }
  }
  async function requestKey(method) {
    if (!accessToken || Date.now() >= expiresAt) { resetToLogin(); throw new Error('Session expired'); }
    const response = await fetch('/v1/keys', { method, headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' });
    if (!response.ok) throw new Error('Request failed');
    return response.json();
  }
  function displayKey(data) {
    existing = data.hasKey === true || Boolean(data.key);
    issueButton.textContent = t(existing ? 'accountRotate' : 'accountIssueToken');
    byId('token-status').textContent = existing ? '' : t('accountNoToken');
    token.textContent = data.key || '';
    byId('token-result').hidden = !data.key;
    byId('kiro-config-panel').hidden = !data.key;
    byId('account-kiro-config').textContent = data.key ? JSON.stringify({ mcpServers: { rsspresso: { url: 'https://api.rsspresso.kumagaias.com/mcp', headers: { Authorization: `Bearer ${data.key}` } } } }, null, 2) : '';
  }
  async function loadAccount() {
    displayKey(await requestKey('GET'));
    loginView.hidden = true; accountView.hidden = false; setStatus('accountConnected');
  }
  emailForm.addEventListener('submit', event => { event.preventDefault(); start(false); });
  byId('account-register').addEventListener('click', () => start(true));
  byId('account-back').addEventListener('click', resetToLogin);
  byId('account-resend').addEventListener('click', async () => {
    busy(codeForm, true);
    try {
      if (stage === 'signup') await cognito.resendConfirmation();
      else await (magicEnabled ? magic : cognito).begin(email());
      setStatus('accountCodeSent');
    } catch { setStatus('accountUnavailable'); }
    finally { busy(codeForm, false); }
  });
  codeForm.addEventListener('submit', async event => {
    event.preventDefault(); if (!codeForm.reportValidity()) return;
    busy(codeForm, true);
    try {
      const code = byId('account-code').value.trim();
      if (stage === 'signup') {
        await cognito.confirmSignUp(code);
        await (magicEnabled ? magic : cognito).begin(email());
        requestCodeView('login'); setStatus('accountSignupVerified');
      } else {
        const result = magicEnabled ? await magic.verify('code', code) : await cognito.verify(code);
        accessToken = result.AccessToken;
        expiresAt = Date.now() + Math.max(0, (result.ExpiresIn || 3600) - 30) * 1000;
        await loadAccount();
      }
    } catch (error) { setStatus(magicEnabled && stage === 'login' && error.status === 400 ? 'accountInvalidProof' : 'accountUnavailable'); }
    finally { busy(codeForm, false); }
  });
  issueButton.addEventListener('click', async () => {
    if (existing && !window.confirm(t('accountRotateConfirm'))) return;
    issueButton.disabled = true;
    try { displayKey(await requestKey('POST')); setStatus('accountConnected'); }
    catch { setStatus('accountUnavailable'); }
    finally { issueButton.disabled = false; }
  });
  byId('sign-out').addEventListener('click', () => { resetToLogin(); setStatus('accountSignInDescription'); });
  byId('copy-token').addEventListener('click', () => navigator.clipboard.writeText(token.textContent).then(() => setStatus('accountCopied')).catch(() => setStatus('accountUnavailable')));
  byId('copy-account-config').addEventListener('click', () => navigator.clipboard.writeText(byId('account-kiro-config').textContent).then(() => setStatus('accountCopied')).catch(() => setStatus('accountUnavailable')));
  document.addEventListener('rsspresso:language', () => {
    setStatus(statusKey);
    if (accountView.hidden === false) issueButton.textContent = t(existing ? 'accountRotate' : 'accountIssueToken');
    byId('token-status').textContent = existing ? '' : t('accountNoToken');
  });
  fetch('/v1/auth/config', { cache: 'no-store' }).then(response => response.ok ? response.json() : Promise.reject())
    .then(config => {
      if (!config.enabled) { setStatus('accountPending'); return; }
      cognito = new CognitoEmailAuth();
      magic = new MagicEmailAuth();
      magicEnabled = config.magicLoginEnabled === true;
      resetToLogin(); setStatus('accountSignInDescription');
      if (link && magicEnabled) {
        magic.challengeId = link[1];
        setStatus('accountLoading');
        magic.verify('link', link[2]).then(result => {
          accessToken = result.AccessToken;
          expiresAt = Date.now() + Math.max(0, (result.ExpiresIn || 3600) - 30) * 1000;
          return loadAccount();
        }).catch(error => setStatus(error.status === 400 ? 'accountInvalidProof' : 'accountUnavailable'));
      }
    }).catch(() => setStatus('accountPending'));
})();
