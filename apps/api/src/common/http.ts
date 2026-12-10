import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { z } from 'zod';

/** Parses a request body or query with a shared schema, or answers 400. */
export function parseInput<S extends z.ZodType>(
  schema: S,
  value: unknown,
): z.output<S> {
  const parsed = schema.safeParse(value ?? {});
  if (!parsed.success) throw new BadRequestException(parsed.error.issues);
  return parsed.data;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Route ids are uuids; anything else is "not found", never a 500. */
export function parseId(value: string): string {
  if (!UUID.test(value)) throw new NotFoundException();
  return value.toLowerCase();
}

/** YYYY-MM-DD to the Date Prisma stores in a DATE column. */
export function toDate(value: string): Date;
export function toDate(value: string | null | undefined): Date | null;
export function toDate(value: string | null | undefined): Date | null {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

/** A DATE column back to YYYY-MM-DD. */
export function fromDate(value: Date): string;
export function fromDate(value: Date | null): string | null;
export function fromDate(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

/** Today in India, as YYYY-MM-DD. */
export function todayInIndia(now = new Date()): string {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}
