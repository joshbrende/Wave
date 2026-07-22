'use client';

import { cn } from '@/lib/utils';

type EqualizerBarsProps = {
  levels: number[];
  playing?: boolean;
  className?: string;
  barClassName?: string;
};

/** Visual EQ bars — levels are 0..1 from the shared player analyser. */
export function EqualizerBars({
  levels,
  playing = false,
  className,
  barClassName,
}: EqualizerBarsProps) {
  return (
    <div
      className={cn('flex h-6 items-end gap-0.5', className)}
      aria-hidden
      data-playing={playing ? 'true' : 'false'}
    >
      {levels.map((level, index) => {
        const height = Math.max(0.12, Math.min(1, level));
        return (
          <span
            key={index}
            className={cn(
              'w-1 rounded-sm bg-primary transition-[height] duration-75',
              !playing && 'opacity-40',
              barClassName,
            )}
            style={{ height: `${Math.round(height * 100)}%` }}
          />
        );
      })}
    </div>
  );
}
