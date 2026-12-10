import type { INestApplication } from '@nestjs/common';
import { toNodeHandler } from 'better-auth/node';
import express from 'express';
import helmet from 'helmet';
import { AUTH, type Auth } from './auth/auth.js';

/**
 * Shared by main.ts and the integration tests. The app must be created with
 * { bodyParser: false }: Better Auth reads the raw request body itself, so
 * its handler is mounted before the JSON parser.
 */
export function configureApp(app: INestApplication): INestApplication {
  const auth = app.get<Auth>(AUTH);
  const server = app.getHttpAdapter().getInstance() as express.Express;
  server.set('trust proxy', 1);
  server.disable('x-powered-by');
  server.use(helmet());
  server.all('/api/auth/{*splat}', toNodeHandler(auth));
  // Payment webhooks are verified over the exact bytes received (ADR-006).
  server.use('/api/webhooks', express.raw({ type: '*/*', limit: '256kb' }));
  server.use(express.json({ limit: '1mb' }));
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  return app;
}
