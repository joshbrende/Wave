import { cn } from '@/lib/utils';

type Props = {
  className?: string;
  /** Scale rings for smaller containers (profile banner vs full landing). */
  size?: 'banner' | 'hero';
};

export function WaveBrandRings({ className, size = 'hero' }: Props) {
  const isBanner = size === 'banner';

  return (
    <div
      aria-hidden
      className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}
    >
      <div
        className={cn(
          'absolute top-1/2 -translate-y-1/2 rounded-full border border-white/10 bg-primary/25',
          isBanner
            ? 'right-[-12%] size-[min(55vw,14rem)] md:right-[4%]'
            : 'right-[-10%] size-[min(70vw,36rem)] md:right-[8%]',
        )}
      />
      <div
        className={cn(
          'absolute top-1/2 -translate-y-1/2 rounded-full bg-primary',
          isBanner
            ? 'right-[-2%] size-[min(38vw,9rem)] md:right-[10%]'
            : 'right-[-4%] size-[min(48vw,24rem)] md:right-[16%]',
        )}
      />
    </div>
  );
}
