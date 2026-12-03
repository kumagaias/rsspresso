import { digestLoginProof, matchesLoginProof, newLoginProof } from './login-proof.js';

test('generates independent code and high-entropy link proofs', () => {
  const first = newLoginProof();
  const second = newLoginProof();
  expect(first.code).toMatch(/^\d{8}$/);
  expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(first.token).not.toBe(second.token);
});

test('proof digests are scoped to the challenge, proof type and secret', () => {
  const { code, token } = newLoginProof();
  const codeHash = digestLoginProof('secret', 'challenge', 'code', code);
  const tokenHash = digestLoginProof('secret', 'challenge', 'link', token);
  expect(matchesLoginProof('secret', 'challenge', 'code', code, codeHash)).toBe(true);
  expect(matchesLoginProof('secret', 'challenge', 'link', token, tokenHash)).toBe(true);
  expect(matchesLoginProof('other', 'challenge', 'code', code, codeHash)).toBe(false);
  expect(matchesLoginProof('secret', 'other', 'code', code, codeHash)).toBe(false);
  expect(matchesLoginProof('secret', 'challenge', 'link', token, codeHash)).toBe(false);
  expect(matchesLoginProof('secret', 'challenge', 'code', 'bad', codeHash)).toBe(false);
  expect(matchesLoginProof('secret', 'challenge', 'code', code, 'invalid')).toBe(false);
});
