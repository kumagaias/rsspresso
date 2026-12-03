(() => {
  const wrapper = document.getElementById('token-issuance');
  if (!wrapper) return;
  const pending = document.getElementById('token-pending');
  const emailForm = document.getElementById('token-email-form');
  const codeForm = document.getElementById('token-code-form');
  const emailInput = document.getElementById('token-email');
  const codeInput = document.getElementById('token-code');
  const replaceButton = document.getElementById('token-replace');
  const verifyButton = document.getElementById('token-verify');
  const status = document.getElementById('token-status');
  const result = document.getElementById('token-result');
  const tokenValue = document.getElementById('token-value');
  let email = '';
  let challengeId = '';
  let statusKey = '';
  let busy = false;

  function showStatus(key) {
    statusKey = key;
    status.textContent = key ? RsspressoI18n.t(key) : '';
  }

  document.addEventListener('rsspresso:language', () => showStatus(statusKey));

  async function post(path, body) {
    const response = await fetch(path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, language: RsspressoI18n.language }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error('request failed');
      error.status = response.status;
      throw error;
    }
    return data;
  }

  emailForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    const button = emailForm.querySelector('button[type="submit"]');
    button.disabled = true;
    showStatus('');
    try {
      email = emailInput.value.trim();
      const data = await post('/v1/token/email/request', { email });
      if (typeof data.challengeId !== 'string') throw new Error('invalid response');
      challengeId = data.challengeId;
      emailForm.hidden = true;
      codeForm.hidden = false;
      replaceButton.hidden = true;
      showStatus('tokenCheckEmail');
      codeInput.focus();
    } catch (error) {
      showStatus(error.status === 429 ? 'tokenRate' : 'tokenError');
    } finally {
      busy = false;
      button.disabled = false;
    }
  });

  async function verify(replace) {
    if (busy || !codeForm.reportValidity()) return;
    busy = true;
    verifyButton.disabled = true;
    replaceButton.disabled = true;
    showStatus('');
    try {
      const data = await post('/v1/token/email/verify', { email, challengeId, code: codeInput.value.trim(), replace });
      if (data.alreadyIssued === true) {
        replaceButton.hidden = false;
        showStatus('tokenAlready');
        return;
      }
      if (data.alreadyIssued !== false || typeof data.token !== 'string' || !data.token) throw new Error('invalid response');
      tokenValue.textContent = data.token;
      result.hidden = false;
      codeForm.hidden = true;
      codeInput.value = '';
      challengeId = '';
      showStatus('tokenIssued');
      result.focus();
    } catch (error) {
      showStatus(error.status === 400 ? 'tokenInvalid' : error.status === 429 ? 'tokenRate' : 'tokenError');
    } finally {
      busy = false;
      verifyButton.disabled = false;
      replaceButton.disabled = false;
    }
  }

  codeForm.addEventListener('submit', event => { event.preventDefault(); verify(false); });
  replaceButton.addEventListener('click', () => verify(true));
  document.getElementById('token-change-email').addEventListener('click', () => {
    codeForm.hidden = true;
    emailForm.hidden = false;
    codeInput.value = '';
    challengeId = '';
    showStatus('');
    emailInput.focus();
  });
  document.getElementById('token-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(tokenValue.textContent); showStatus('copied'); }
    catch { showStatus('tokenError'); }
  });
  document.getElementById('token-clear').addEventListener('click', () => {
    tokenValue.textContent = '';
    result.hidden = true;
    emailForm.hidden = false;
    showStatus('');
  });
  window.addEventListener('pagehide', () => {
    tokenValue.textContent = '';
    result.hidden = true;
  });

  fetch('/v1/auth/config').then(response => response.ok ? response.json() : {})
    .then(config => {
      if (config.emailTokenEnabled === true) { pending.hidden = true; wrapper.hidden = false; }
      else if (config.enabled === true) { pending.hidden = true; document.getElementById('account-link').hidden = false; }
    }).catch(() => {});
})();
