'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { classifyApiError } from '@/src/lib/api-errors';
import type { MeUser } from '@/src/lib/server-api';

type Props = {
  me: MeUser;
  onSaved?: (next: MeUser) => void;
  onActivated?: () => void;
};

export function CreatorProfileForm({ me, onSaved, onActivated }: Props) {
  const router = useRouter();
  const isCreator = me.roles.includes('CREATOR');
  const [bio, setBio] = useState(me.creatorProfile?.bio ?? '');
  const [dayJob, setDayJob] = useState(me.creatorProfile?.dayJob ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activated, setActivated] = useState(isCreator);

  useEffect(() => {
    setBio(me.creatorProfile?.bio ?? '');
    setDayJob(me.creatorProfile?.dayJob ?? '');
    if (me.roles.includes('CREATOR')) {
      setActivated(true);
    }
  }, [me]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    setError(null);

    try {
      const res = await fetch('/api/me/creator-profile', {
        method: isCreator ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bio: bio.trim() || null,
          dayJob: dayJob.trim() || null,
        }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        const issue = classifyApiError(new Error(body.error ?? 'Could not save creator profile'));
        setError(issue.message);
        return;
      }

      const wasCreator = isCreator;
      setMessage(
        wasCreator
          ? 'Creator profile updated.'
          : 'Creator profile activated — your studio is ready.',
      );
      setActivated(true);

      const profileRes = await fetch('/api/me', { cache: 'no-store' });
      if (profileRes.ok) {
        const next = (await profileRes.json()) as MeUser;
        onSaved?.(next);
        if (!wasCreator) {
          onActivated?.();
        }
      } else {
        router.refresh();
      }
    } catch (err) {
      setError(classifyApiError(err).message);
    } finally {
      setBusy(false);
    }
  }

  if (activated) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 size-5 text-primary" />
            <div>
              <CardTitle className="text-lg">Creator profile active</CardTitle>
              <CardDescription>
                You can upload or claim tracks, publish releases, and view studio analytics.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {me.creatorProfile?.dayJob || dayJob ? (
            <p className="text-sm font-medium">{me.creatorProfile?.dayJob || dayJob}</p>
          ) : null}
          {me.creatorProfile?.bio || bio ? (
            <p className="text-sm text-muted-foreground">{me.creatorProfile?.bio || bio}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/creator">Open creator studio</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/creator/upload">Upload a track</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/creator/claims">Claim a track</Link>
            </Button>
            <Button type="button" variant="ghost" onClick={() => setActivated(false)}>
              Edit profile
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card id="creator-profile-form">
      <CardHeader>
        <CardTitle className="text-lg">Creator profile</CardTitle>
        <CardDescription>
          Add a headline and bio to unlock the Creator role and studio tools on Wave.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="day-job">Day job / headline</Label>
            <Input
              id="day-job"
              value={dayJob}
              onChange={(event) => setDayJob(event.target.value)}
              placeholder="Carpenter · accountant · teacher"
              maxLength={120}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="bio">Bio</Label>
            <textarea
              id="bio"
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              placeholder="What kind of AI music do you make?"
              rows={4}
              maxLength={500}
              className="flex min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
            />
          </div>
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          {message ? (
            <Alert>
              <AlertDescription>{message}</AlertDescription>
            </Alert>
          ) : null}
          <Button type="submit" disabled={busy}>
            {busy ? 'Activating…' : 'Activate creator profile'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
