import Image from 'next/image';
import Link from 'next/link';
import { AuthControls } from '@/src/components/AuthControls';
import { LandingPlayer } from '@/src/components/LandingPlayer';
import { SignedInRedirect } from '@/src/components/SignedInRedirect';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { fetchTracks } from '@/src/lib/api';

export const dynamic = 'force-dynamic';

export default async function LandingPage() {
  const tracks = await fetchTracks({ limit: 1 }).catch(() => []);
  const featured = tracks[0] ?? null;

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0a0a0a] text-white">
      <SignedInRedirect />

      {/* Brand disc — solid purple plane, not a gradient wash */}
      <div
        aria-hidden
        className="pointer-events-none absolute right-[-10%] top-1/2 size-[min(70vw,36rem)] -translate-y-1/2 rounded-full border border-white/10 bg-primary/25 md:right-[8%]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute right-[-4%] top-1/2 size-[min(48vw,24rem)] -translate-y-1/2 rounded-full bg-primary md:right-[16%]"
      />

      <header className="relative z-10 flex items-center justify-between gap-4 px-5 py-5 md:px-10">
        <Link href="/" className="flex items-center gap-3" aria-label="Wave home">
          <Image
            src="/logo-white.png"
            alt="Wave"
            width={140}
            height={46}
            className="h-9 w-auto"
            priority
          />
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle variant="ghost" className="text-white hover:bg-white/10 hover:text-white" />
          <AuthControls variant="landing" />
        </div>
      </header>

      <main className="relative z-10 grid min-h-[calc(100vh-5.5rem)] grid-rows-[1fr_auto] px-5 pb-8 pt-10 md:px-10 md:pb-10 md:pt-16">
        <section className="flex max-w-xl flex-col justify-center">
          <p className="mb-4 font-display text-6xl font-bold leading-none tracking-tight md:text-8xl">
            Wave
          </p>
          <h1 className="font-display text-2xl font-bold leading-tight md:text-3xl">
            AI music, on its own stage.
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/65 md:text-base">
            Stream creator catalog, follow charts, and commission the next drop — built for
            AI-native sound.
          </p>
          <div className="mt-8">
            <Link
              href="/discover"
              className="text-sm font-medium text-white/70 underline-offset-4 hover:text-white hover:underline"
            >
              Browse without an account →
            </Link>
          </div>
        </section>

        <div className="mt-10 md:mt-0 md:max-w-md">
          <LandingPlayer track={featured} />
        </div>
      </main>
    </div>
  );
}
