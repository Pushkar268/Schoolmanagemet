'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { authClient } from '@/lib/auth-client';

/** Sends people to sign-in or to their schools. */
export default function Home() {
  const router = useRouter();
  const { data, isPending } = authClient.useSession();

  useEffect(() => {
    if (isPending) return;
    router.replace(data ? '/schools' : '/login');
  }, [data, isPending, router]);

  return <p className="m-auto text-muted">Loading…</p>;
}
