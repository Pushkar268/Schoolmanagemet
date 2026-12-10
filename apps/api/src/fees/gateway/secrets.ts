import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import type { AppConfig } from '../../config.js';

/**
 * Encrypts a school's gateway secrets at rest with AES-256-GCM. The stored
 * text is `v1.<iv>.<tag>.<ciphertext>` in base64url, so tampering fails to
 * decrypt instead of returning garbage.
 */
export class SecretBox {
  constructor(private readonly key: Buffer) {
    if (key.length !== 32) throw new Error('The secrets key must be 32 bytes');
  }

  static fromConfig(
    config: Pick<AppConfig, 'PAYMENT_SECRETS_KEY' | 'BETTER_AUTH_SECRET'>,
  ) {
    const key = config.PAYMENT_SECRETS_KEY
      ? Buffer.from(config.PAYMENT_SECRETS_KEY, 'base64')
      : // Development and tests only: production refuses to start without a key.
        createHash('sha256')
          .update(`payment-secrets:${config.BETTER_AUTH_SECRET}`)
          .digest();
    return new SecretBox(key);
  }

  seal(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return ['v1', iv, tag, body]
      .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
      .join('.');
  }

  open(sealed: string): string {
    const [version, iv, tag, body] = sealed.split('.');
    if (version !== 'v1' || !iv || !tag || body === undefined) {
      throw new Error('Unreadable secret');
    }
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.key,
      Buffer.from(iv, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(body, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }
}
