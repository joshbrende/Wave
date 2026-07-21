import Link from 'next/link';
import { auth } from '@clerk/nextjs/server';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AuthControls } from '@/src/components/AuthControls';
import { FollowButton } from '@/src/components/FollowButton';
import { EmptyState, PageHeader, SectionHeader } from '@/src/components/PageChrome';
import { RoleList } from '@/src/components/RoleBadge';
import { TrackCard } from '@/src/components/TrackBits';
import { fetchMe, listFollows, listSaves } from '@/src/lib/server-api';
import { isCreator } from '@/src/lib/roles';
import type { CatalogTrack } from '@/src/lib/api';

export const dynamic = 'force-dynamic';

export default async function LibraryPage() {
  const { userId } = await auth();

  if (!userId) {
    return (
      <>
        <PageHeader title="Library" hint="Sign in to sync saves and follows" action={<AuthControls variant="header" />} />
        <EmptyState>
          <Link href="/sign-in" className="text-primary underline-offset-4 hover:underline">
            Sign in
          </Link>{' '}
          to save tracks and follow creators.
        </EmptyState>
      </>
    );
  }

  let me: Awaited<ReturnType<typeof fetchMe>> | null = null;
  let saves: Awaited<ReturnType<typeof listSaves>> = [];
  let follows: Awaited<ReturnType<typeof listFollows>> = [];
  let error: string | null = null;

  try {
    [me, saves, follows] = await Promise.all([fetchMe(), listSaves(), listFollows()]);
  } catch (err) {
    error = err instanceof Error ? err.message : 'Could not load library from the API';
  }

  const savedTracks = saves
    .map((save) => save.track)
    .filter((track): track is CatalogTrack => Boolean(track));

  return (
    <>
      <PageHeader
        title="Library"
        hint="Saves · follows · account"
        action={<AuthControls variant="header" />}
      />

      {error ? (
        <EmptyState>
          Could not reach the API. Confirm Nest is on <code>http://localhost:3000</code> with
          matching Clerk keys.
          <br />
          <span className="mt-2 block text-xs">{error}</span>
        </EmptyState>
      ) : null}

      {me ? (
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-4">
          <div className="min-w-0">
            <p className="font-display text-lg font-bold">
              {me.displayName?.trim() || me.email || 'Wave listener'}
            </p>
            <p className="text-sm text-muted-foreground">{me.email ?? 'Signed in'}</p>
            <div className="mt-2">
              <RoleList roles={me.roles} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            <Link href="/profile" className="text-primary underline-offset-4 hover:underline">
              Edit profile
            </Link>
            {isCreator(me.roles) ? (
              <>
                <Link href="/creator/upload" className="text-primary underline-offset-4 hover:underline">
                  Upload a track
                </Link>
                <Link href="/creator/claims" className="text-primary underline-offset-4 hover:underline">
                  Claim inbox
                </Link>
              </>
            ) : (
              <Link href="/profile#creator" className="text-primary underline-offset-4 hover:underline">
                Become a creator
              </Link>
            )}
          </div>
        </div>
      ) : null}

      <section className="mb-10">
        <SectionHeader title="Saved tracks" hint={`${savedTracks.length} saved`} />
        {savedTracks.length === 0 ? (
          <EmptyState>
            Nothing saved yet — tap the bookmark on Discover or Charts.
            <br />
            <Link href="/discover" className="mt-2 inline-block text-primary underline-offset-4 hover:underline">
              Browse Discover
            </Link>
          </EmptyState>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {savedTracks.map((track) => (
              <TrackCard key={track.id} track={track} queue={savedTracks} saved />
            ))}
          </div>
        )}
      </section>

      <section className="mb-8">
        <SectionHeader title="Following" hint={`${follows.length} creators`} />
        {follows.length === 0 ? (
          <EmptyState>
            Follow creators from tracks that have a Wave creator profile.
          </EmptyState>
        ) : (
          <ul className="flex list-none flex-col gap-3 p-0">
            {follows.map((follow) => (
              <li key={follow.id}>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0 pb-2">
                    <div>
                      <CardTitle className="text-base">
                        {follow.creator?.displayName ?? 'Creator'}
                      </CardTitle>
                      <CardDescription>
                        {follow.creator?.verified ? 'Verified · ' : ''}
                        {follow.creator?.bio ?? 'Wave creator'}
                      </CardDescription>
                    </div>
                    <FollowButton
                      creatorProfileId={follow.creatorProfileId}
                      initialFollowing
                    />
                  </CardHeader>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-sm text-muted-foreground">
        <Link href="/commission" className="text-primary underline-offset-4 hover:underline">
          Browse commissions
        </Link>
        {' · '}
        <Link href="/profile" className="text-primary underline-offset-4 hover:underline">
          Profile
        </Link>
      </p>
    </>
  );
}
