/**
 * Creates a super admin (ADR-008), or makes an existing sign-in one. The
 * super admin opens every school with every permission and is the only
 * person who can delete records or schools.
 *
 *   pnpm --filter api super-admin:create <email> "<name>"
 *
 * A new account gets a temporary password, printed once.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { emailSignInSchema } from '@school/validation';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { findOrCreateEmailUser } from '../src/users/accounts.js';

async function main() {
  const [email, ...nameParts] = process.argv.slice(2);
  const name = nameParts.join(' ').trim();
  const valid = emailSignInSchema.shape.email.safeParse(email);
  if (!valid.success || name.length < 2) {
    console.error(
      'Usage: pnpm --filter api super-admin:create <email> "<name>"',
    );
    process.exit(1);
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
  });
  try {
    const user = await findOrCreateEmailUser(prisma, {
      name,
      email: valid.data,
    });
    await prisma.user.update({
      where: { id: user.id },
      data: { isPlatformAdmin: true },
    });
    console.log(`${valid.data} is a super admin.`);
    if (user.temporaryPassword) {
      console.log(`Temporary password (shown once): ${user.temporaryPassword}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main();
