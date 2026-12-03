/* Cognito email-code flow through the same-origin confidential-client broker. */
(() => {
  class CognitoEmailAuth {
    constructor() { this.session = ''; this.username = ''; }
    async call(action, fields = {}) {
      const response = await fetch('/v1/auth/email', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, email: this.username, ...fields }), cache: 'no-store',
      });
      if (!response.ok) throw new Error('Authentication request failed');
      return response.json();
    }
    async signUp(email) { this.username = email.trim(); return this.call('signup'); }
    async confirmSignUp(code) { return this.call('confirm', { code }); }
    async resendConfirmation() { return this.call('resend'); }
    async begin(email) {
      this.username = email.trim();
      const result = await this.call('begin');
      if (typeof result.session !== 'string' || !result.session) throw new Error('Email OTP unavailable');
      this.session = result.session;
    }
    async verify(code) {
      if (!this.session || !/^\d{6,8}$/.test(code)) throw new Error('Invalid sign-in challenge');
      const result = await this.call('verify', { code, session: this.session });
      if (!result.accessToken || !result.expiresIn) throw new Error('Sign-in incomplete');
      this.session = '';
      return { AccessToken: result.accessToken, ExpiresIn: result.expiresIn };
    }
  }
  window.CognitoEmailAuth = CognitoEmailAuth;
})();
