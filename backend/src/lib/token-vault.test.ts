import { randomBytes } from 'node:crypto';
import { encryptUserToken, decryptUserToken } from './token-vault.js';

test('encrypts tokens with fresh nonces and binds ciphertext to the owner', () => {
  const key = randomBytes(32).toString('base64url');
  const first = encryptUserToken('secret-token', 'user-a', key);
  const second = encryptUserToken('secret-token', 'user-a', key);
  expect(first).not.toContain('secret-token');
  expect(first).not.toEqual(second);
  expect(decryptUserToken(first, 'user-a', key)).toBe('secret-token');
  expect(() => decryptUserToken(first, 'user-b', key)).toThrow();
  const pieces = first.split('.');
  pieces[3] = Buffer.from('tampered').toString('base64url');
  expect(() => decryptUserToken(pieces.join('.'), 'user-a', key)).toThrow();
});

test('fails closed when the key is missing or invalid', () => {
  expect(() => encryptUserToken('secret', 'user', '')).toThrow();
  expect(() => encryptUserToken('secret', 'user', 'bad')).toThrow();
});
