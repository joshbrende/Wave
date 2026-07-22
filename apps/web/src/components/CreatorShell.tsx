'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Disc3,
  FileCheck2,
  LayoutDashboard,
  Music2,
  Sparkles,
  Upload,
  UserRound,
  Wallet,
} from 'lucide-react';
import { type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { AuthControls } from '@/src/components/AuthControls';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/creator', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/creator/tracks', label: 'My tracks', icon: Music2 },
  { href: '/creator/upload', label: 'Upload', icon: Upload },
  { href: '/creator/claims', label: 'Claim inbox', icon: FileCheck2 },
  { href: '/creator/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/creator/payouts', label: 'Payouts', icon: Wallet },
];

function isActive(pathname: string, href: string, exact?: boolean) {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function CreatorShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside className="hidden w-56 shrink-0 flex-col border-r border-border/60 bg-card/80 px-4 py-5 backdrop-blur md:flex">
        <Link href="/creator" className="mb-8 flex items-center gap-2 px-2">
          <Image src="/logo.png" alt="Wave" width={120} height={40} className="h-8 w-auto dark:hidden" priority />
          <Image src="/logo-white.png" alt="Wave" width={120} height={40} className="hidden h-8 w-auto dark:block" priority />
          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
            Studio
          </span>
        </Link>

        <nav className="flex flex-1 flex-col gap-1">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Creator
          </p>
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all duration-200',
                  active
                    ? 'wave-nav-active'
                    : 'text-muted-foreground hover:bg-primary/10 hover:text-foreground',
                )}
              >
                <Icon className="size-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto space-y-3 border-t border-border/60 pt-4">
          <div className="flex items-center gap-2 px-2">
            <ThemeToggle variant="ghost" />
            <span className="text-xs text-muted-foreground">Theme</span>
          </div>
          <Link
            href="/profile"
            className="flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-primary/10 hover:text-foreground"
          >
            <UserRound className="size-4" />
            Profile
          </Link>
          <Link
            href="/discover"
            className="flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-primary/10 hover:text-foreground"
          >
            <Disc3 className="size-4" />
            Listener app
          </Link>
          <AuthControls variant="sidebar" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 bg-card/50 px-5 py-4 backdrop-blur md:px-8">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Creator studio</p>
            <h1 className="font-display text-xl font-bold tracking-tight text-foreground md:text-2xl">
              Your AI catalog command center
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle className="hidden md:inline-flex" />
            <Button asChild variant="outline" size="sm" className="rounded-xl">
              <Link href="/studios">
                <Sparkles className="size-4" />
                Partner studios
              </Link>
            </Button>
            <Button asChild size="sm" className="rounded-xl">
              <Link href="/creator/upload">
                <Upload className="size-4" />
                Upload a track
              </Link>
            </Button>
            <div className="md:hidden">
              <AuthControls variant="header" />
            </div>
          </div>
        </header>

        <main className="wave-canvas flex-1 overflow-auto px-5 py-6 md:px-8 md:py-8">{children}</main>

        <nav className="flex gap-1 overflow-x-auto border-t border-border/60 bg-card/80 px-2 py-2 backdrop-blur md:hidden">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex min-w-16 flex-1 flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] font-semibold transition-all',
                  active ? 'wave-nav-active' : 'text-muted-foreground hover:bg-primary/10',
                )}
              >
                <Icon className="size-4" />
                {item.label.split(' ')[0]}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
