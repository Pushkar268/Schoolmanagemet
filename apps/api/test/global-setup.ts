import { execSync } from 'node:child_process';
import './env.js';

/**
 * Applies any pending migrations to the test database. It never wipes data:
 * every test run creates its own schools and people with unique names.
 */
export default function setup() {
  execSync('pnpm exec prisma migrate deploy', {
    stdio: 'inherit',
    env: process.env,
  });
}
