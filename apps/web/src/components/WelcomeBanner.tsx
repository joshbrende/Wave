'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { isCreator } from '@/src/lib/roles';

export function WelcomeBanner({
  roles,
  onSetupCreator,
}: {
  roles: string[];
  onSetupCreator?: () => void;
}) {
  const searchParams = useSearchParams();
  const welcome = searchParams.get('welcome') === '1';

  if (!welcome) return null;

  return (
    <Card className="border-border bg-card">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">Welcome to Wave</CardTitle>
        <CardDescription>
          {isCreator(roles)
            ? 'Your creator studio is ready — upload or claim tracks, then publish your catalog.'
            : 'Start by saving tracks, or set up your creator profile to upload or claim AI releases.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2 pt-0">
        <Button asChild variant="outline" size="sm">
          <Link href="/discover">Explore catalog</Link>
        </Button>
        {isCreator(roles) ? (
          <Button asChild size="sm">
            <Link href="/creator">Open studio</Link>
          </Button>
        ) : onSetupCreator ? (
          <Button type="button" size="sm" onClick={onSetupCreator}>
            Set up creator profile
          </Button>
        ) : (
          <Button asChild size="sm">
            <Link href="/profile?tab=creator">Set up creator profile</Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
