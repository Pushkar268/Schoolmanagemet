/**
 * Resets a forgotten password from the command line: gives the account a new
 * temporary password, printed once, and signs it out everywhere. For when
 * nobody can use "Forgot password?" (no email provider yet, or the super
 * admin's own account).
 *
 *   pnpm --filter api password:reset <email>
 *
 * In the Docker stack (the migrate image has the scripts):
 *   docker compose --profile app run --rm migrate pnpm --filter api password:reset <email>
 */
import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { emailSignInSchema } from '@school/validation';
import { hashPassword } from 'better-auth/crypto';
import { PrismaClient } from '../src/generated/prisma/client.js';

async function main() {
  const valid = emailSignInSchema.shape.email.safeParse(process.argv[2]);
  if (!valid.success) {
    console.error('Usage: pnpm --filter api password:reset <email>');
    process.exit(1);
  }
  const email = valid.data.toLowerCase();
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
  });
  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      console.error(`No account with the email ${email}`);
      process.exitCode = 1;
      return;
    }
    const password = randomBytes(9).toString('base64url');
    const hash = await hashPassword(password);
    const updated = await prisma.account.updateMany({
      where: { userId: user.id, providerId: 'credential' },
      data: { password: hash },
    });
    if (updated.count === 0) {
      await prisma.account.create({
        data: {
          id: randomUUID(),
          accountId: user.id,
          providerId: 'credential',
          userId: user.id,
          password: hash,
        },
      });
    }
    await prisma.session.deleteMany({ where: { userId: user.id } });
    console.log(
      `New temporary password for ${email} (shown once): ${password}`,
    );
    console.log('They can change it on My profile after signing in.');
  } finally {
    await prisma.$disconnect();
  }
}

void main();
