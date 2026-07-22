'use client';

import { SignInButton, SignUpButton, UserButton, useAuth, useUser } from '@clerk/nextjs';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type AuthVariant = 'sidebar' | 'header' | 'landing';

export function AuthControls({ variant = 'sidebar' }: { variant?: AuthVariant }) {
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const isSidebar = variant === 'sidebar';
  const isLanding = variant === 'landing';

  if (isSignedIn) {
    const label = user?.fullName?.trim() || user?.primaryEmailAddress?.emailAddress || 'Account';

    return (
      <div
        className={cn(
          'flex items-center gap-3',
          isSidebar && 'border-t border-sidebar-border px-1 pt-4',
        )}
      >
        <UserButton
          appearance={{
            elements: {
              avatarBox: 'size-8',
            },
          }}
        >
          <UserButton.MenuItems>
            <UserButton.Link label="Profile" labelIcon={<span aria-hidden>👤</span>} href="/profile" />
            <UserButton.Link
              label="Creator studio"
              labelIcon={<span aria-hidden>🎛</span>}
              href="/creator"
            />
            <UserButton.Link label="Library" labelIcon={<span aria-hidden>♥</span>} href="/library" />
          </UserButton.MenuItems>
        </UserButton>
        {isSidebar ? (
          <Link
            href="/profile"
            className="min-w-0 flex-1 truncate text-xs text-sidebar-foreground/80 hover:text-sidebar-foreground hover:underline"
          >
            {label}
          </Link>
        ) : null}
        {isLanding ? (
          <Button asChild size="sm" className="rounded-full bg-white text-black hover:bg-white/90">
            <Link href="/discover">Open Wave</Link>
          </Button>
        ) : null}
      </div>
    );
  }

  if (isLanding) {
    return (
      <div className="flex items-center gap-2">
        <Button
          asChild
          size="sm"
          variant="ghost"
          className="rounded-full px-4 text-white hover:bg-white/10 hover:text-white"
        >
          <Link href="/sign-up">Sign up</Link>
        </Button>
        <Button asChild size="sm" className="rounded-full bg-white px-4 text-black hover:bg-white/90">
          <Link href="/sign-in">Log in</Link>
        </Button>
      </div>
    );
  }

  return (
    <div
      className={
        isSidebar
          ? 'flex flex-col gap-2 border-t border-sidebar-border pt-4'
          : 'flex items-center gap-2'
      }
    >
      <Button
        asChild
        variant={isSidebar ? 'secondary' : 'outline'}
        size="sm"
        className={
          isSidebar
            ? 'w-full bg-sidebar-accent text-sidebar-foreground hover:bg-sidebar-accent/80'
            : undefined
        }
      >
        <Link href="/sign-in">Sign in</Link>
      </Button>
      <Button asChild size="sm" className={isSidebar ? 'w-full' : undefined}>
        <Link href="/sign-up">Sign up</Link>
      </Button>
    </div>
  );
}
