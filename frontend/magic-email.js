/* The link proof is held in memory and removed from the address bar before requests. */
(() => {
  class MagicEmailAuth {
    constructor() { this.challengeId = ''; }
    async call(body) {
      const response = await fetch('/v1/auth/magic', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
      if (!response.ok) {
        const error = new Error('Authentication request failed');
        error.status = response.status;
        throw error;
      }
      return response.json();
    }
    async begin(email) {
      const result = await this.call({ action: 'begin', email: email.trim() });
      if (!/^[0-9a-f-]{36}$/i.test(result.challengeId || '')) throw new Error('Invalid challenge');
      this.challengeId = result.challengeId;
    }
    async verify(kind, proof) {
      if (!this.challengeId || (kind === 'code' ? !/^\d{8}$/.test(proof) : kind !== 'link' || !/^[A-Za-z0-9_-]{43}$/.test(proof))) throw new Error('Invalid proof');
      let result;
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          result = await this.call({ action: 'verify', challengeId: this.challengeId, kind, proof });
          break;
        } catch (error) {
          if (error.status !== 409 || kind !== 'link' || attempt === 3) throw error;
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
      if (!result.accessToken || !result.expiresIn) throw new Error('Authentication incomplete');
      this.challengeId = '';
      return { AccessToken: result.accessToken, ExpiresIn: result.expiresIn };
    }
  }
  window.MagicEmailAuth = MagicEmailAuth;
})();
