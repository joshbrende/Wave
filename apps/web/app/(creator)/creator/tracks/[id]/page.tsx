import Link from 'next/link';
import { auth } from '@clerk/nextjs/server';
import { CreatorTrackDetail } from '@/src/components/CreatorTrackDetail';
import { EmptyState } from '@/src/components/PageChrome';
import { fetchCategories, fetchGenerationPlatforms } from '@/src/lib/api';
import { getCreatorStats, getCreatorTrack } from '@/src/lib/server-api';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

export default async function CreatorTrackDetailPage({ params }: Params) {
  const { userId } = await auth();
  if (!userId) {
    return (
      <EmptyState>
        <Link href="/sign-in" className="text-primary underline-offset-4 hover:underline">Sign in</Link> to manage your track.
      </EmptyState>
    );
  }

  const { id } = await params;
  try {
    const [track, categories, platforms] = await Promise.all([
      getCreatorTrack(id),
      fetchCategories(),
      fetchGenerationPlatforms(),
    ]);
    const stats = await getCreatorStats(id).catch(() => null);
    return (
      <CreatorTrackDetail track={track} categories={categories} platforms={platforms} stats={stats} />
    );
  } catch (error) {
    return <EmptyState>{error instanceof Error ? error.message : 'Could not load this track.'}</EmptyState>;
  }
}
