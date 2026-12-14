import { Prisma } from '../generated/prisma/client.js';

/** A unique constraint refused the write (Prisma P2002). */
export function isUniqueViolation(e: unknown): boolean {
  return (
    e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002'
  );
}

/** The unique constraint or index a P2002 names, when Prisma reports it. */
export function violatedConstraint(e: unknown): string {
  if (!(e instanceof Prisma.PrismaClientKnownRequestError)) return '';
  return JSON.stringify(e.meta ?? {});
}
