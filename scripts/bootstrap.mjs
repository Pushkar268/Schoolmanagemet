#!/usr/bin/env node
// One-command local setup: pnpm bootstrap
//
// 1. Checks Node.js and pnpm.
// 2. Writes apps/api/.env, apps/web/.env and apps/mobile/.env from their
//    examples if they do not exist yet (with a fresh random auth secret and
//    this computer's LAN address for the phone). Existing files are kept.
// 3. Starts PostgreSQL and Redis with Docker Compose and waits until they
//    are healthy. Pass --no-docker to use your own PostgreSQL instead.
// 4. Installs packages, builds the shared packages, applies migrations and
//    seeds the demo school with one person in every role.
//
// Safe to run again: nothing is overwritten and the seed only upserts.
import { execSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const useDocker = !args.has('--no-docker');

const step = (n, text) => console.log(`\n\x1b[1m[${n}/5] ${text}\x1b[0m`);
const ok = (text) => console.log(`  \x1b[32m✓\x1b[0m ${text}`);
const fail = (text) => {
  console.error(`\n\x1b[31m✗ ${text}\x1b[0m\n`);
  process.exit(1);
};
const run = (cmd, opts = {}) => {
  const result = spawnSync(cmd, {
    cwd: root,
    stdio: 'inherit',
    shell: true,
    ...opts,
  });
  return result.status === 0;
};
const quiet = (cmd) => {
  try {
    execSync(cmd, { cwd: root, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

// 1. Tools -------------------------------------------------------------
step(1, 'Checking tools');
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 12)) {
  fail(
    `Node.js 22.12 or newer is needed (you have ${process.versions.node}). See .nvmrc.`,
  );
}
ok(`Node.js ${process.versions.node}`);
if (!quiet('pnpm --version')) {
  fail('pnpm is missing. Run: corepack enable');
}
ok('pnpm');
if (useDocker) {
  if (!quiet('docker compose version')) {
    fail(
      'Docker Compose is missing. Install Docker Desktop, or run with --no-docker and your own PostgreSQL 16 (see README).',
    );
  }
  if (!quiet('docker info')) {
    fail('Docker is installed but not running. Start Docker and try again.');
  }
  ok('Docker');
}

// 2. Environment files -------------------------------------------------
step(2, 'Environment files');
function lanAddress() {
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family === 'IPv4' && !a.internal) return a.address;
    }
  }
  return 'localhost';
}
const envFiles = [
  {
    path: 'apps/api/.env',
    edit: (text) =>
      text.replace(
        /^BETTER_AUTH_SECRET=.*$/m,
        `BETTER_AUTH_SECRET="${randomBytes(32).toString('base64')}"`,
      ),
  },
  { path: 'apps/web/.env', edit: (text) => text },
  {
    path: 'apps/mobile/.env',
    edit: (text) =>
      text.replace(
        /^EXPO_PUBLIC_API_URL=.*$/m,
        `EXPO_PUBLIC_API_URL=http://${lanAddress()}:4000`,
      ),
  },
];
for (const { path, edit } of envFiles) {
  const target = join(root, path);
  if (existsSync(target)) {
    ok(`${path} already exists, kept as it is`);
    continue;
  }
  copyFileSync(`${target}.example`, target);
  writeFileSync(target, edit(readFileSync(target, 'utf8')));
  ok(`${path} created`);
}

// 3. Database ----------------------------------------------------------
step(3, 'Database');
if (useDocker) {
  if (!run('docker compose up -d --wait postgres redis')) {
    fail(
      'PostgreSQL or Redis did not start. Is something else using port 5432 or 6379? Try: docker compose logs postgres',
    );
  }
  ok('PostgreSQL 16 and Redis are running (docker compose)');
} else {
  ok('Using your own PostgreSQL from apps/api/.env (DATABASE_URL)');
}

// 4. Packages ----------------------------------------------------------
step(4, 'Packages');
if (!run('pnpm install')) fail('pnpm install failed');
if (!run('pnpm --filter "./packages/**" build')) {
  fail('Building the shared packages failed');
}
ok('Installed and built shared packages');

// 5. Migrations and demo data -----------------------------------------
step(5, 'Migrations and demo school');
if (!run('pnpm --filter api db:deploy')) {
  fail(
    useDocker
      ? 'Migrations failed. See the error above.'
      : 'Migrations failed. Check DATABASE_URL in apps/api/.env, and that the school_app role exists (README, "Without Docker").',
  );
}
if (!run('pnpm --filter api db:seed')) fail('Seeding the demo school failed');

console.log(`
\x1b[1m\x1b[32mReady.\x1b[0m Start everything with:

  pnpm dev

  Web    http://localhost:3000
  API    http://localhost:4000/api/health
  Mobile scan the QR code from the Expo output with Expo Go

Staff sign in with password Password123!
  admin@demo.school         school admin
  principal@demo.school     principal
  frontoffice@demo.school   front office
  accounts@demo.school      back office (accounts)
  teacher@demo.school       teacher
  platform@school.dev       platform admin

Parent 9800000001 and student 9800000002 sign in with a code that the API
prints in the pnpm dev output.
`);
