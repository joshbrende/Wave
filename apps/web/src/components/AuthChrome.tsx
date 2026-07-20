import Image from 'next/image';
import Link from 'next/link';
import { type ReactNode } from 'react';
import { Disc3, Mic2, Sparkles, TrendingUp } from 'lucide-react';

const FEATURES = [
  { icon: Disc3, title: 'Stream AI catalog', body: 'Discover, save, and rate tracks from partner studios.' },
  { icon: TrendingUp, title: 'Live charts', body: 'Listener saves and ratings feed real chart rankings.' },
  { icon: Sparkles, title: 'Commission moments', body: 'Vote and boost campaigns to crown the next drop.' },
  { icon: Mic2, title: 'Creator studio', body: 'Claim partner tracks, publish releases, track payouts.' },
];

export function AuthChrome({
  mode,
  children,
}: {
  mode: 'sign-in' | 'sign-up';
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-[#0a0a0a] px-10 py-12 text-white lg:flex lg:flex-col">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-24 top-1/3 size-80 rounded-full bg-primary/30 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute bottom-0 right-0 size-96 rounded-full bg-primary/20 blur-3xl"
        />

        <Link href="/" className="relative z-10 flex items-center gap-3" aria-label="Wave home">
          <Image
            src="/logo-white.png"
            alt="Wave"
            width={140}
            height={46}
            className="h-9 w-auto"
            priority
          />
        </Link>

        <div className="relative z-10 my-auto max-w-md">
          <p className="font-display text-sm font-semibold uppercase tracking-[0.2em] text-primary">
            {mode === 'sign-in' ? 'Welcome back' : 'Join Wave'}
          </p>
          <h1 className="mt-3 font-display text-4xl font-bold leading-tight tracking-tight">
            {mode === 'sign-in'
              ? 'Pick up where your queue left off.'
              : 'Your account for AI-native music.'}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-white/65">
            One login for listening, creator studio, commissions, and payouts — synced through
            Clerk and the Wave API.
          </p>

          <ul className="mt-10 space-y-4">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <li key={feature.title} className="flex gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/10">
                    <Icon className="size-4 text-primary" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{feature.title}</p>
                    <p className="text-xs leading-relaxed text-white/55">{feature.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-white/40">
          By continuing you agree to Wave&apos;s{' '}
          <Link href="/terms" className="text-white/60 underline-offset-4 hover:text-white hover:underline">
            Terms of Service
          </Link>{' '}
          and{' '}
          <Link href="/privacy" className="text-white/60 underline-offset-4 hover:text-white hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      </div>

      <div className="flex flex-col bg-background">
        <header className="flex items-center justify-between gap-3 px-5 py-5 lg:px-10">
          <Link href="/" className="flex items-center gap-2 lg:hidden" aria-label="Wave home">
            <Image src="/logo.png" alt="Wave" width={100} height={34} className="h-8 w-auto" />
          </Link>
          <p className="ml-auto text-sm text-muted-foreground">
            {mode === 'sign-in' ? (
              <>
                New here?{' '}
                <Link href="/sign-up" className="font-medium text-primary underline-offset-4 hover:underline">
                  Create account
                </Link>
              </>
            ) : (
              <>
                Already on Wave?{' '}
                <Link href="/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">
                  Sign in
                </Link>
              </>
            )}
          </p>
        </header>

        <div className="flex flex-1 flex-col items-center justify-center px-5 pb-10 lg:px-10">
          <div className="w-full max-w-md">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
