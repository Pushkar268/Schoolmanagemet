'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui';
import { setSelectedSchool } from '@/lib/api';
import { authClient } from '@/lib/auth-client';

export function SignOutButton() {
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      onClick={async () => {
        await authClient.signOut();
        setSelectedSchool(null);
        router.replace('/login');
      }}
    >
      Sign out
    </Button>
  );
}
