import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  APP_DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z
    .string()
    .min(32, 'Use at least 32 random characters (openssl rand -base64 32)'),
  BETTER_AUTH_URL: z.url().default('http://localhost:3000'),
  TRUSTED_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ROOT_DOMAIN: z.string().default('localhost'),
  /** Folder for uploaded documents with the local storage driver. */
  STORAGE_DIR: z.string().default('./storage'),
  /**
   * 32 random bytes, base64 (openssl rand -base64 32). Encrypts each
   * school's Razorpay secrets. Required in production.
   */
  PAYMENT_SECRETS_KEY: z
    .string()
    .refine((v) => Buffer.from(v, 'base64').length === 32, {
      message: 'Use 32 random bytes, base64 (openssl rand -base64 32)',
    })
    .optional(),
  /** Razorpay's API, overridable only for tests. */
  RAZORPAY_API_URL: z.url().default('https://api.razorpay.com/v1'),
  ALLOW_LOCAL_STORAGE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type AppConfig = z.infer<typeof envSchema>;

const productionRules = (c: AppConfig) =>
  c.NODE_ENV !== 'production' || !!c.PAYMENT_SECRETS_KEY;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  if (!productionRules(parsed.data)) {
    throw new Error(
      'Invalid environment configuration:\n  PAYMENT_SECRETS_KEY: required in production',
    );
  }
  return parsed.data;
}

export const APP_CONFIG = Symbol('APP_CONFIG');
