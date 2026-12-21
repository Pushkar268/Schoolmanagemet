'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ROLE_LABELS, areasFor, isAreaReady } from '@school/types';
import { SignOutButton } from '@/components/sign-out-button';
import { SchoolProvider, useSchool } from '@/lib/use-school';

function Header() {
  const ctx = useSchool();
  const pathname = usePathname();
  const links = areasFor(ctx.permissions).filter(
    (a) => a.href && isAreaReady(a),
  );
  return (
    <header className="border-b border-line bg-surface print:hidden">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/dashboard" className="leading-tight">
            <span className="block font-semibold">{ctx.school.name}</span>
            <span className="text-xs text-muted">
              {ctx.roles.map((r) => ROLE_LABELS[r]).join(', ')}
            </span>
          </Link>
          <nav className="flex flex-wrap gap-1 text-sm">
            {links.map((a) => {
              const active = pathname.startsWith(a.href!);
              return (
                <Link
                  key={a.key}
                  href={a.href!}
                  className={`rounded-lg px-3 py-2 ${active ? 'bg-brand/10 font-medium text-brand' : 'text-muted hover:text-ink'}`}
                >
                  {a.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="flex items-center gap-1 text-sm">
          <Link
            href={
              ctx.roles.includes('super_admin') || ctx.roles.includes('support')
                ? '/platform'
                : '/schools'
            }
            className="rounded-lg px-3 py-2 text-brand hover:bg-brand/5"
          >
            {ctx.roles.includes('super_admin')
              ? 'Super admin console'
              : ctx.roles.includes('support')
                ? 'Support console'
                : 'Switch school'}
          </Link>
          <Link
            href="/profile"
            className="rounded-lg px-3 py-2 text-brand hover:bg-brand/5"
          >
            My profile
          </Link>
          <SignOutButton />
        </div>
      </div>
    </header>
  );
}

/** Frame for every school page: loads the school, shows the navigation. */
export function SchoolShell({ children }: { children: ReactNode }) {
  return (
    <SchoolProvider>
      <div className="flex flex-1 flex-col">
        <Header />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
          {children}
        </main>
      </div>
    </SchoolProvider>
  );
}

/** Shown when the person's roles do not allow a page. */
export function NotAllowed() {
  return (
    <p className="text-muted">
      Your role at this school does not include this page.
    </p>
  );
}
