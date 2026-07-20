'use client';

import Image from 'next/image';
import { useState } from 'react';
import { coverColor } from '@/src/lib/api';
import {
  IMAGE_QUALITY,
  PUBLIC_ASSETS,
  picsumCoverUrl,
} from '@/src/lib/media-assets';
import { cn } from '@/lib/utils';

type CoverSize = 'sm' | 'md' | 'xl';

const LOCAL_FALLBACK: Record<CoverSize, string> = {
  sm: PUBLIC_ASSETS.coverPlaceholder.sm,
  md: PUBLIC_ASSETS.coverPlaceholder.md,
  xl: PUBLIC_ASSETS.coverPlaceholder.xl,
};

const SIZES_ATTR: Record<CoverSize, string> = {
  sm: '56px',
  md: '(max-width: 768px) 50vw, 200px',
  xl: '(max-width: 1024px) 100vw, 640px',
};

type Props = {
  trackId: string;
  title?: string;
  /** Real cover URL when API/R2 provides one */
  src?: string | null;
  size?: CoverSize;
  fill?: boolean;
  className?: string;
  dim?: boolean;
};

/**
 * Track cover: real `src` → Picsum demo photo (seeded by track id) → local SVG.
 */
export function TrackCover({
  trackId,
  title,
  src,
  size = 'md',
  fill = false,
  className,
  dim = false,
}: Props) {
  const tint = coverColor(trackId);
  const preferred = src?.trim() || picsumCoverUrl(trackId, size);
  const [imageSrc, setImageSrc] = useState(preferred);
  const isSvg = imageSrc.endsWith('.svg');

  return (
    <div
      className={cn(
        'relative overflow-hidden',
        fill ? 'absolute inset-0' : 'size-full',
        className,
      )}
      style={{ background: tint }}
    >
      {isSvg ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageSrc}
          alt={title ? `Cover for ${title}` : ''}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <Image
          src={imageSrc}
          alt={title ? `Cover for ${title}` : ''}
          fill
          sizes={SIZES_ATTR[size]}
          quality={IMAGE_QUALITY.cover}
          className="object-cover"
          priority={size === 'xl'}
          onError={() => setImageSrc(LOCAL_FALLBACK[size])}
        />
      )}
      {dim ? <span aria-hidden className="absolute inset-0 bg-black/35" /> : null}
    </div>
  );
}
