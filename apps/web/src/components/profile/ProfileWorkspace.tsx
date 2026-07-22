'use client';

import Link from 'next/link';
import {
  CalendarDays,
  Heart,
  Mail,
  Mic2,
  Shield,
  Sparkles,
  UserRound,
  Users,
} from 'lucide-react';
import { UserProfile } from '@clerk/nextjs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CreatorProfileForm } from '@/src/components/CreatorProfileForm';
import { RoleBadge, RoleList } from '@/src/components/RoleBadge';
import { WelcomeBanner } from '@/src/components/WelcomeBanner';
import { WaveBrandRings } from '@/src/components/WaveBrandRings';
import { SyncStatusBanner } from '@/src/components/profile/SyncStatusBanner';
import { waveClerkAppearance } from '@/src/lib/clerk-appearance';
import { classifyApiError } from '@/src/lib/api-errors';
import { isCreator, ROLE_META, type WaveRole } from '@/src/lib/roles';
import type { MeUser } from '@/src/lib/server-api';
import { cn } from '@/lib/utils';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

export type ClerkProfileSnapshot = {
  userId: string;
  fullName: string | null;
  email: string | null;
  imageUrl: string | null;
  createdAt: number | null;
};

export type ProfileStats = {
  saves: number;
  follows: number;
};

type TabId = 'overview' | 'account' | 'creator' | 'legal';

function formatMemberSince(timestamp: number | null) {
  if (!timestamp) return 'Recently joined';
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(
    new Date(timestamp),
  );
}

function parseTab(value: string | null): TabId {
  if (value === 'overview' || value === 'account' || value === 'creator' || value === 'legal') {
    return value;
  }
  return 'overview';
}

function RoleCards({
  roles,
  synced,
  onActivateCreator,
}: {
  roles: string[];
  synced: boolean;
  onActivateCreator: () => void;
}) {
  const active = new Set(roles);
  const showcase: WaveRole[] = ['LISTENER', 'CREATOR', 'SUBSCRIBER'];

  return (
    <div className="grid gap-3 md:grid-cols-3">
      {showcase.map((role) => {
        const meta = ROLE_META[role];
        const enabled = role === 'LISTENER' ? synced : active.has(role);
        return (
          <Card key={role} className={cn(!enabled && 'opacity-70')}>
            <CardHeader className="pb-2">
              <RoleBadge role={role} />
              <CardTitle className="text-sm font-semibold">{meta.label}</CardTitle>
              <CardDescription className="text-xs leading-relaxed">{meta.description}</CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              {role === 'CREATOR' && synced && !active.has('CREATOR') ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full"
                  type="button"
                  onClick={onActivateCreator}
                >
                  Set up creator profile
                </Button>
              ) : null}
              {role === 'CREATOR' && active.has('CREATOR') ? (
                <Button asChild size="sm" className="w-full">
                  <Link href="/creator">Open studio</Link>
                </Button>
              ) : null}
              {role === 'LISTENER' && synced ? (
                <Button asChild size="sm" variant="outline" className="w-full">
                  <Link href="/library">Open library</Link>
                </Button>
              ) : null}
              {!synced ? (
                <p className="text-xs text-muted-foreground">Available after Wave sync</p>
              ) : null}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

export function ProfileWorkspace({
  clerk,
  initialMe,
  initialStats,
  initialError,
}: {
  clerk: ClerkProfileSnapshot;
  initialMe: MeUser | null;
  initialStats: ProfileStats | null;
  initialError: string | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<TabId>(() => parseTab(searchParams.get('tab')));
  const [me, setMe] = useState<MeUser | null>(initialMe);
  const [stats, setStats] = useState<ProfileStats | null>(initialStats);
  const [syncError, setSyncError] = useState<string | null>(initialError);
  const [retrying, setRetrying] = useState(false);

  const syncIssue = useMemo(
    () => (syncError ? classifyApiError(new Error(syncError)) : null),
    [syncError],
  );

  const displayName =
    me?.displayName?.trim() ||
    clerk.fullName?.trim() ||
    clerk.email?.split('@')[0] ||
    'Wave member';
  const email = me?.email ?? clerk.email;
  const roles = me?.roles ?? (syncError ? [] : ['LISTENER']);
  const synced = Boolean(me);
  const initials = displayName.charAt(0).toUpperCase();

  const selectTab = useCallback(
    (next: string) => {
      const value = parseTab(next);
      setTab(value);
      router.replace(value === 'overview' ? '/profile' : `/profile?tab=${value}`, {
        scroll: false,
      });
    },
    [router],
  );

  const openCreatorTab = useCallback(() => {
    selectTab('creator');
  }, [selectTab]);

  useEffect(() => {
    const fromQuery = parseTab(searchParams.get('tab'));
    if (searchParams.get('tab') || fromQuery !== 'overview') {
      setTab(fromQuery);
    }
  }, [searchParams]);

  useEffect(() => {
    function applyHash() {
      const hash = window.location.hash;
      if (hash === '#creator' || hash === '#creator-panel') {
        selectTab('creator');
      }
    }

    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, [selectTab]);

  const retrySync = useCallback(async () => {
    setRetrying(true);
    try {
      const res = await fetch('/api/me', { cache: 'no-store' });
      const body = (await res.json()) as MeUser & { error?: string };
      if (!res.ok) {
        setSyncError(body.error ?? 'Sync failed');
        return;
      }
      setMe(body);
      setSyncError(null);

      const [savesRes, followsRes] = await Promise.all([
        fetch('/api/listener/saves'),
        fetch('/api/listener/follows'),
      ]);
      const saves = savesRes.ok ? ((await savesRes.json()) as unknown[]) : [];
      const follows = followsRes.ok ? ((await followsRes.json()) as unknown[]) : [];
      setStats({ saves: saves.length, follows: follows.length });
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : 'Sync failed');
    } finally {
      setRetrying(false);
    }
  }, []);

  return (
    <div className="space-y-6">
      <Suspense fallback={null}>
        <WelcomeBanner roles={roles} onSetupCreator={openCreatorTab} />
      </Suspense>

      {syncIssue ? (
        <SyncStatusBanner
          title={syncIssue.title}
          message={syncIssue.message}
          kind={syncIssue.kind}
          developerHint={syncIssue.developerHint}
          onRetry={retrySync}
          retrying={retrying}
        />
      ) : null}

      <Card className="overflow-hidden">
        <div className="relative h-24 bg-[#0a0a0a]">
          <WaveBrandRings size="banner" />
        </div>
        <CardContent className="space-y-5 pt-0">
          <div className="-mt-10 flex flex-wrap items-end gap-4">
            <Avatar className="size-20 rounded-xl border-4 border-card">
              {clerk.imageUrl ? (
                <AvatarImage src={clerk.imageUrl} alt="" className="rounded-xl object-cover" />
              ) : null}
              <AvatarFallback className="rounded-xl bg-primary text-lg text-primary-foreground">
                {initials}
              </AvatarFallback>
            </Avatar>

            <div className="min-w-0 flex-1 space-y-2 pb-1">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight">{displayName}</h2>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                  {email ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="size-3.5" />
                      {email}
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="size-3.5" />
                    Member since {formatMemberSince(clerk.createdAt)}
                  </span>
                </p>
              </div>
              {synced ? (
                <RoleList roles={roles} />
              ) : (
                <p className="text-xs text-muted-foreground">Roles sync when Wave connects</p>
              )}
            </div>

            <div className="flex flex-wrap gap-2 pb-1">
              <Button asChild variant="outline" size="sm">
                <Link href="/library">Library</Link>
              </Button>
              {isCreator(roles) ? (
                <Button asChild size="sm">
                  <Link href="/creator">Creator studio</Link>
                </Button>
              ) : (
                <Button size="sm" variant="secondary" type="button" onClick={openCreatorTab}>
                  Become a creator
                </Button>
              )}
            </div>
          </div>

          {stats ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-muted px-4 py-3">
                <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <Heart className="size-3.5" />
                  Saved tracks
                </p>
                <p className="mt-1 font-display text-2xl font-bold">{stats.saves}</p>
              </div>
              <div className="rounded-lg border border-border bg-muted px-4 py-3">
                <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <Users className="size-3.5" />
                  Following
                </p>
                <p className="mt-1 font-display text-2xl font-bold">{stats.follows}</p>
              </div>
              <div className="rounded-lg border border-border bg-muted px-4 py-3">
                <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <Mic2 className="size-3.5" />
                  Creator status
                </p>
                <p className="mt-1 font-display text-2xl font-bold">
                  {isCreator(roles) ? 'Active' : 'Off'}
                </p>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={selectTab} className="w-full">
        <TabsList>
          <TabsTrigger value="overview">
            <UserRound />
            Overview
          </TabsTrigger>
          <TabsTrigger value="account">
            <Shield />
            Account
          </TabsTrigger>
          <TabsTrigger value="creator">
            <Mic2 />
            Creator
          </TabsTrigger>
          <TabsTrigger value="legal">
            <Sparkles />
            Legal
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <section>
            <h3 className="mb-3 font-display text-lg font-bold">Your Wave roles</h3>
            <RoleCards roles={roles} synced={synced} onActivateCreator={openCreatorTab} />
          </section>

          {me?.creatorProfile?.bio || me?.creatorProfile?.dayJob ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Public creator headline</CardTitle>
                <CardDescription>Visible on attributed tracks and in the studio</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {me.creatorProfile.dayJob ? (
                  <p className="font-medium text-foreground">{me.creatorProfile.dayJob}</p>
                ) : null}
                {me.creatorProfile.bio ? (
                  <p className="leading-relaxed text-muted-foreground">{me.creatorProfile.bio}</p>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Quick links</CardTitle>
              <CardDescription>Jump into the rest of Wave</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-2">
              {[
                { href: '/discover', label: 'Discover catalog' },
                { href: '/charts', label: 'Browse charts' },
                { href: '/commission', label: 'Commission campaigns' },
                { href: '/studios', label: 'Partner AI studios' },
              ].map((link) => (
                <Button key={link.href} asChild variant="outline" className="justify-start">
                  <Link href={link.href}>{link.label}</Link>
                </Button>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="account">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Sign-in & security</CardTitle>
              <CardDescription>
                Manage email, password, and connected accounts through Clerk.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <UserProfile
                appearance={{
                  ...waveClerkAppearance,
                  elements: {
                    ...waveClerkAppearance.elements,
                    rootBox: 'w-full max-w-none',
                    card: 'shadow-none border-0 p-0 w-full',
                    navbar: 'hidden',
                    pageScrollBox: 'p-0',
                  },
                }}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="creator" className="space-y-4" id="creator-panel">
          {me ? (
            <CreatorProfileForm
              key={me.id}
              me={me}
              onSaved={(next) => {
                setMe(next);
                setSyncError(null);
              }}
              onActivated={openCreatorTab}
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Creator profile</CardTitle>
                <CardDescription>
                  Wave needs to sync your account before you can activate a creator profile.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Your Clerk sign-in is active. Start the Wave API and database, then retry sync to
                  unlock the creator form.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={() => void retrySync()} disabled={retrying}>
                    {retrying ? 'Syncing…' : 'Retry sync'}
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/discover">Browse while you wait</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="legal">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Legal & privacy</CardTitle>
              <CardDescription>Policies that apply to your Wave account</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p className="text-muted-foreground">
                Wave processes listening activity, saves, ratings, commission votes, and creator
                claim data as described in our policies.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button asChild variant="outline">
                  <Link href="/terms">Terms of Service</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/privacy">Privacy Policy</Link>
                </Button>
              </div>
              <Separator />
              <p className="text-xs text-muted-foreground">
                Partner, admin, and artist portal roles are provisioned by Wave staff. Questions:{' '}
                <a
                  href="mailto:legal@wave.audio"
                  className="text-primary underline-offset-4 hover:underline"
                >
                  legal@wave.audio
                </a>
              </p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
