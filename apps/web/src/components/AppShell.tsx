'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Disc3,
  FileCheck2,
  Heart,
  LayoutGrid,
  Mic2,
  Pause,
  Play,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  TrendingUp,
  Building2,
  UserRound,
} from 'lucide-react';
import { type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthControls } from '@/src/components/AuthControls';
import { EqualizerBars } from '@/src/components/EqualizerBars';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { TrackCover } from '@/src/components/TrackCover';
import { usePlayer } from '@/src/components/PlayerProvider';
import { RateControl } from '@/src/components/RateControl';
import { SaveButton } from '@/src/components/SaveButton';
import { formatDuration, trackArtist } from '@/src/lib/api';
import { cn } from '@/lib/utils';

const LISTEN_NAV = [
  { href: '/discover', label: 'Discover', icon: LayoutGrid },
  { href: '/browse', label: 'Browse', icon: Search },
  { href: '/charts', label: 'Charts', icon: TrendingUp },
  { href: '/commission', label: 'Commission', icon: Sparkles },
];

const LIBRARY_NAV = [
  { href: '/library', label: 'Library', icon: Heart },
  { href: '/profile', label: 'Profile', icon: UserRound },
];

const CREATE_NAV = [
  { href: '/creator', label: 'Creator studio', icon: Mic2 },
  { href: '/studios', label: 'AI studios', icon: Building2 },
];

const MOBILE_NAV = [...LISTEN_NAV, ...LIBRARY_NAV, ...CREATE_NAV];

function ShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { current, playing, progress, source, error, levels, toggle, playNext, playPrev } =
    usePlayer();

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const q = String(form.get('q') ?? '').trim();
    router.push(q ? `/browse?q=${encodeURIComponent(q)}` : '/browse');
  }

  function isActive(href: string) {
    return href === '/discover' ? pathname === '/discover' : pathname.startsWith(href);
  }

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="hidden w-60 shrink-0 flex-col gap-6 border-r border-sidebar-border bg-sidebar px-4 py-5 text-sidebar-foreground md:flex">
        <Link href="/discover" className="px-1" aria-label="Wave Discover">
          <Image
            src="/logo-white.png"
            alt="Wave"
            width={160}
            height={52}
            className="h-10 w-auto"
            priority
          />
        </Link>

        <nav className="flex flex-col gap-1">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-sidebar-foreground/40">
            Listen
          </p>
          {LISTEN_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all duration-200',
                  active
                    ? 'wave-nav-active'
                    : 'text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground',
                )}
              >
                <Icon className="size-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <nav className="flex flex-col gap-1">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-sidebar-foreground/40">
            Library
          </p>
          {LIBRARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all duration-200',
                  active
                    ? 'wave-nav-active'
                    : 'text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground',
                )}
              >
                <Icon className="size-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <nav className="flex flex-col gap-1">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-sidebar-foreground/40">
            Create
          </p>
          {CREATE_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all duration-200',
                  active
                    ? 'wave-nav-active'
                    : 'text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground',
                )}
              >
                <Icon className="size-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto flex flex-col gap-3">
          <div className="flex items-center gap-2 px-1">
            <ThemeToggle variant="sidebar" />
            <span className="text-xs text-sidebar-foreground/50">Theme</span>
          </div>
          <form onSubmit={onSearch}>
            <Input
              name="q"
              placeholder="Search catalog..."
              aria-label="Search catalog"
              className="rounded-xl border-sidebar-border bg-sidebar-accent text-sidebar-foreground placeholder:text-sidebar-foreground/40"
            />
          </form>
          <AuthControls variant="sidebar" />
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-border/60 bg-background/80 px-4 py-3 backdrop-blur md:hidden">
          <Link href="/discover" aria-label="Wave Discover">
            <Image
              src="/logo.png"
              alt="Wave"
              width={120}
              height={40}
              className="h-8 w-auto dark:hidden"
              priority
            />
            <Image
              src="/logo-white.png"
              alt="Wave"
              width={120}
              height={40}
              className="hidden h-8 w-auto dark:block"
              priority
            />
          </Link>
          <form onSubmit={onSearch} className="min-w-0 flex-1">
            <Input
              name="q"
              placeholder="Search..."
              aria-label="Search catalog"
              className="h-9 rounded-xl"
            />
          </form>
          <ThemeToggle variant="ghost" />
          <AuthControls variant="header" />
        </header>

        <main className="wave-canvas flex-1 overflow-auto px-5 py-6 md:px-8 md:py-8">
          {children}
        </main>

        <nav className="flex gap-1 overflow-x-auto border-t border-border bg-background px-2 py-2 md:hidden">
          {MOBILE_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex min-w-18 flex-1 flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] font-semibold transition-all',
                  active ? 'wave-nav-active' : 'text-muted-foreground hover:bg-primary/10',
                )}
              >
                <Icon className="size-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <footer className="grid h-18 grid-cols-[1fr_auto] items-center gap-3 border-t border-sidebar-border bg-player px-4 text-player-foreground md:grid-cols-[minmax(12rem,18rem)_1fr_minmax(8rem,14rem)] md:gap-4 md:px-5">
          <div className="flex min-w-0 items-center gap-3">
            {current ? (
              <div className="relative size-11 shrink-0 overflow-hidden rounded-xl">
                <TrackCover
                  trackId={current.id}
                  title={current.title}
                  src={current.artworkUrl}
                  size="sm"
                  fill
                />
              </div>
            ) : (
              <div className="size-11 shrink-0 rounded-xl bg-[#27272a]" />
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {current?.title ?? 'Nothing playing'}
              </p>
              <p className="truncate text-xs text-player-foreground/55">
                {current
                  ? `${trackArtist(current)}${source === 'demo' ? ' · demo audio' : ''}`
                  : 'Pick a track to start'}
              </p>
              {error ? (
                <p className="truncate text-[11px] text-amber-300/90">{error}</p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col items-center gap-2">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="text-player-foreground/70 hover:bg-white/10 hover:text-player-foreground"
                aria-label="Previous"
                onClick={playPrev}
                disabled={!current}
              >
                <SkipBack />
              </Button>
              <Button
                type="button"
                size="icon"
                className="rounded-full"
                aria-label={playing ? 'Pause' : 'Play'}
                onClick={toggle}
                disabled={!current}
              >
                {playing ? <Pause /> : <Play />}
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="text-player-foreground/70 hover:bg-white/10 hover:text-player-foreground"
                aria-label="Next"
                onClick={playNext}
                disabled={!current}
              >
                <SkipForward />
              </Button>
            </div>
            <div className="hidden h-1 w-56 overflow-hidden rounded-full bg-white/15 md:block">
              <div
                className="h-full bg-primary transition-[width] duration-200"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
          </div>

          <div className="hidden items-center justify-end gap-3 text-xs text-player-foreground/50 md:flex">
            {current ? (
              <>
                <RateControl trackId={current.id} />
                <SaveButton
                  trackId={current.id}
                  className="text-player-foreground/80 hover:bg-white/10 hover:text-player-foreground"
                />
              </>
            ) : null}
            <EqualizerBars levels={levels} playing={playing} className="h-5" />
            <Disc3 className="size-3.5" />
            {current ? formatDuration(current.durationMs) : 'Wave'}
          </div>
        </footer>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return <ShellInner>{children}</ShellInner>;
}
