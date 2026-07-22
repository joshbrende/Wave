import Link from 'next/link';
import { auth } from '@clerk/nextjs/server';
import { ClaimInbox } from '@/src/components/ClaimInbox';
import { EmptyState, PageHeader } from '@/src/components/PageChrome';
import { listCreatorInbox } from '@/src/lib/server-api';

export const dynamic = 'force-dynamic';

export default async function CreatorClaimsPage() {
  const { userId } = await auth();
  if (!userId) {
    return (
      <EmptyState>
        <Link href="/sign-in" className="text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>{' '}
        to claim partner tracks.
      </EmptyState>
    );
  }

  let inbox: Awaited<ReturnType<typeof listCreatorInbox>> = [];
  let error: string | null = null;

  try {
    inbox = await listCreatorInbox();
  } catch (err) {
    error = err instanceof Error ? err.message : 'Could not load claim inbox';
  }

  return (
    <>
      <PageHeader
        title="Claim inbox"
        hint="Verify ownership of partner-ingested AI tracks"
      />
      {error ? <EmptyState>{error}</EmptyState> : <ClaimInbox initialInbox={inbox} />}
    </>
  );
}
