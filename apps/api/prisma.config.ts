import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Migrations run as the database owner (DATABASE_URL). The running API
// connects as the restricted school_app role (APP_DATABASE_URL), which is
// subject to Row-Level Security.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env['DATABASE_URL'],
  },
});
