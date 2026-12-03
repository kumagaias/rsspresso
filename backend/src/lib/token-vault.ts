import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/** Encrypt bearer tokens with a runtime-injected key and bind them to their owner. */
export function encryptUserToken(token: string, userId: string, encodedKey: string): string {
  const key = decodeKey(encodedKey);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(userId, 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), ciphertext.toString('base64url')].join('.');
}

export function decryptUserToken(envelope: string, userId: string, encodedKey: string): string {
  const key = decodeKey(encodedKey);
  const [version, nonce, tag, payload, extra] = envelope.split('.');
  if (version !== 'v1' || !nonce || !tag || !payload || extra !== undefined) throw new Error('Invalid token envelope');
  const iv = Buffer.from(nonce, 'base64url');
  const authTag = Buffer.from(tag, 'base64url');
  if (iv.length !== 12 || authTag.length !== 16) throw new Error('Invalid token envelope');
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(userId, 'utf8'));
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(Buffer.from(payload, 'base64url')), decipher.final()]).toString('utf8');
}

function decodeKey(encoded: string): Buffer {
  if (!/^[A-Za-z0-9_-]{43}$/.test(encoded)) throw new Error('Token encryption key is not configured');
  const key = Buffer.from(encoded, 'base64url');
  if (key.length !== 32 || key.toString('base64url') !== encoded) throw new Error('Token encryption key is invalid');
  return key;
}
