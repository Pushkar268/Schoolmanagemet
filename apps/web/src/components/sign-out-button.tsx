'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui';
import { setSelectedSchool } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import { setMe } from '@/lib/use-me';

export function SignOutButton() {
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      onClick={async () => {
        await authClient.signOut();
        setSelectedSchool(null);
        setMe(null);
        router.replace('/login');
      }}
    >
      Sign out
    </Button>
  );
}
