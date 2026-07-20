import Link from 'next/link';
import { auth } from '@clerk/nextjs/server';
import { CreatorTrackList } from '@/src/components/CreatorTrackList';
import { EmptyState, PageHeader } from '@/src/components/PageChrome';
import { listCreatorTracks } from '@/src/lib/server-api';

export const dynamic = 'force-dynamic';

export default async function CreatorTracksPage() {
  const { userId } = await auth();
  if (!userId) {
    return (
      <EmptyState>
        <Link href="/sign-in" className="text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>{' '}
        to manage your tracks.
      </EmptyState>
    );
  }

  let tracks: Awaited<ReturnType<typeof listCreatorTracks>> = [];
  let error: string | null = null;

  try {
    tracks = await listCreatorTracks();
  } catch (err) {
    error = err instanceof Error ? err.message : 'Could not load tracks';
  }

  return (
    <>
      <PageHeader
        title="My tracks"
        hint="Attributed catalog — publish when ready for listeners"
      />
      {error ? <EmptyState>{error}</EmptyState> : <CreatorTrackList tracks={tracks} />}
    </>
  );
}
