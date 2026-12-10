import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Defaults for integration tests: a separate school_test database. CI sets
// these through the environment instead.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??=
  'postgresql://postgres:postgres@localhost:5432/school_test';
process.env.APP_DATABASE_URL ??=
  'postgresql://school_app:school_app@localhost:5432/school_test';
process.env.BETTER_AUTH_SECRET ??= 'test-secret-at-least-32-characters-long';
process.env.BETTER_AUTH_URL ??= 'http://localhost:3000';
process.env.TRUSTED_ORIGINS ??= 'http://localhost:3000';
process.env.ROOT_DOMAIN ??= 'example.test';
process.env.STORAGE_DIR ??= join(tmpdir(), 'school-test-storage');
