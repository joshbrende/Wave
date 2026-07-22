'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useTheme } from '@/src/components/ThemeProvider';

type Props = {
  variant?: 'default' | 'sidebar' | 'ghost';
  className?: string;
};

export function ThemeToggle({ variant = 'default', className }: Props) {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className={cn('size-9 rounded-full opacity-0', className)}
        aria-hidden
      />
    );
  }

  const isDark = (theme === 'system' ? resolvedTheme : theme) === 'dark';

  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      className={cn(
        'size-9 rounded-full transition-all',
        variant === 'sidebar' &&
          'text-sidebar-foreground/70 hover:bg-primary/15 hover:text-primary hover:shadow-[0_0_18px_rgba(176,38,255,0.25)]',
        variant === 'ghost' && 'hover:bg-primary/10 hover:text-primary',
        variant === 'default' &&
          'border border-border/60 bg-background/80 hover:border-primary/40 hover:bg-primary/10 hover:text-primary hover:shadow-[0_0_20px_rgba(176,38,255,0.2)]',
        className,
      )}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
    >
      {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}
