import Link from 'next/link';
import { Suspense } from 'react';
import { auth, currentUser } from '@clerk/nextjs/server';
import { AuthControls } from '@/src/components/AuthControls';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { EmptyState, PageHeader } from '@/src/components/PageChrome';
import {
  ProfileWorkspace,
  type ClerkProfileSnapshot,
  type ProfileStats,
} from '@/src/components/profile/ProfileWorkspace';
import { classifyApiError } from '@/src/lib/api-errors';
import { fetchMe, listFollows, listSaves } from '@/src/lib/server-api';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const { userId } = await auth();

  if (!userId) {
    return (
      <>
        <PageHeader
          title="Profile"
          hint="Your Wave identity, roles, and creator settings"
          action={<AuthControls variant="header" />}
        />
        <EmptyState>
          <Link href="/sign-in" className="text-primary underline-offset-4 hover:underline">
            Sign in
          </Link>{' '}
          to manage your Wave profile.
        </EmptyState>
      </>
    );
  }

  const user = await currentUser();
  const clerk: ClerkProfileSnapshot = {
    userId,
    fullName: user?.fullName ?? null,
    email: user?.primaryEmailAddress?.emailAddress ?? null,
    imageUrl: user?.imageUrl ?? null,
    createdAt: user?.createdAt ?? null,
  };

  let me: Awaited<ReturnType<typeof fetchMe>> | null = null;
  let stats: ProfileStats | null = null;
  let syncError: string | null = null;

  try {
    me = await fetchMe();
    const [saves, follows] = await Promise.all([listSaves(), listFollows()]);
    stats = { saves: saves.length, follows: follows.length };
  } catch (error) {
    syncError = classifyApiError(error).message;
  }

  return (
    <>
      <PageHeader
        title="Profile"
        hint="Your Wave identity, roles, and creator settings"
        action={
          <>
            <ThemeToggle />
            <AuthControls variant="header" />
          </>
        }
      />

      <Suspense fallback={null}>
        <ProfileWorkspace
          clerk={clerk}
          initialMe={me}
          initialStats={stats}
          initialError={syncError}
        />
      </Suspense>
    </>
  );
}
