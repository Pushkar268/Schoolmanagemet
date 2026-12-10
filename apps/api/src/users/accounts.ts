import { randomBytes, randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import type { PrismaClient } from '../generated/prisma/client.js';

type Db = Pick<PrismaClient, 'user' | 'account'>;

export interface ProvisionedUser {
  id: string;
  name: string;
  /** Set only when the account was just created. Shown once, never stored. */
  temporaryPassword?: string;
}

/** Email address stand-in for people who only have a mobile number. */
export function placeholderEmail(phoneNumber: string): string {
  return `${phoneNumber.replace(/\D/g, '')}@phone.invalid`;
}

function temporaryPassword(): string {
  return randomBytes(9).toString('base64url');
}

/**
 * Finds a staff member by email or creates their sign-in with a temporary
 * password. Until invite emails are wired up, the caller shows the temporary
 * password once to the admin who added them.
 */
export async function findOrCreateEmailUser(
  db: Db,
  input: { name: string; email: string; password?: string },
): Promise<ProvisionedUser> {
  const email = input.email.toLowerCase();
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return { id: existing.id, name: existing.name };

  const password = input.password ?? temporaryPassword();
  const id = randomUUID();
  await db.user.create({
    data: {
      id,
      name: input.name,
      email,
      emailVerified: false,
      accounts: {
        create: {
          id: randomUUID(),
          accountId: id,
          providerId: 'credential',
          password: await hashPassword(password),
        },
      },
    },
  });
  return {
    id,
    name: input.name,
    temporaryPassword: input.password ? undefined : password,
  };
}

/** Finds a parent or student by mobile number, or registers the number. */
export async function findOrCreatePhoneUser(
  db: Db,
  input: { name: string; phoneNumber: string },
): Promise<ProvisionedUser> {
  const existing = await db.user.findUnique({
    where: { phoneNumber: input.phoneNumber },
  });
  if (existing) return { id: existing.id, name: existing.name };

  const id = randomUUID();
  await db.user.create({
    data: {
      id,
      name: input.name,
      email: placeholderEmail(input.phoneNumber),
      phoneNumber: input.phoneNumber,
      phoneNumberVerified: false,
    },
  });
  return { id, name: input.name };
}
