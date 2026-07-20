/**
 * Wave media asset conventions — sizes, local public paths, and future R2 keys.
 * Keep in sync with `.cursor/rules/wave-images.mdc`.
 */

export const IMAGE_QUALITY = {
  /** Next/Image quality for photos & covers (1–100). */
  cover: 85,
  avatar: 80,
  brand: 100,
  studioBanner: 85,
} as const;

/** Canonical pixel sizes (1×). Serve WebP/AVIF when uploading to R2. */
export const IMAGE_SIZES = {
  cover: {
    /** Full bleed / lightbox */
    xl: 1200,
    /** Discover / track cards */
    md: 600,
    /** Lists, player thumb */
    sm: 300,
    aspect: '1:1' as const,
  },
  avatar: {
    profile: 256,
    nav: 64,
    chip: 32,
    aspect: '1:1' as const,
  },
  studioBanner: {
    width: 800,
    height: 400,
    aspect: '2:1' as const,
  },
  brandLogo: {
    /** Display height in UI; source PNGs stay sharp */
    heightSm: 32,
    heightMd: 40,
    heightLg: 52,
  },
} as const;

/** Local static files under `apps/web/public` (dev + marketing). */
export const PUBLIC_ASSETS = {
  brandLogo: '/brand/logo.png',
  brandLogoWhite: '/brand/logo-white.png',
  /** Brand-ring SVGs — fallback if Picsum is blocked offline */
  coverPlaceholder: {
    xl: '/covers/placeholder-1200.svg',
    md: '/covers/placeholder-600.svg',
    sm: '/covers/placeholder-300.svg',
  },
  avatarPlaceholder: '/avatars/placeholder-256.svg',
  studioBannerPlaceholder: '/studios/placeholder-800x400.svg',
  demoAudio: '/demo/preview.mp3',
} as const;

/**
 * Demo catalog covers via Lorem Picsum (no API key).
 * Seeded by track id so the same track always gets the same photo.
 * @see https://picsum.photos
 */
export function picsumCoverUrl(
  trackId: string,
  size: keyof typeof IMAGE_SIZES.cover = 'md',
) {
  const px =
    size === 'xl'
      ? IMAGE_SIZES.cover.xl
      : size === 'sm'
        ? IMAGE_SIZES.cover.sm
        : IMAGE_SIZES.cover.md;
  const seed = encodeURIComponent(trackId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'wave');
  return `https://picsum.photos/seed/${seed}/${px}/${px}`;
}

/**
 * Future R2 object key layout (when covers leave solid `coverColor`).
 * Audio already uses Track.objectKey freely; prefer this shape for new uploads.
 */
export function r2CoverKey(trackId: string, size: '1200' | '600' | '300' = '1200') {
  return `covers/${trackId}/cover-${size}.webp`;
}

export function r2AvatarKey(userId: string) {
  return `avatars/${userId}/avatar-256.webp`;
}

export function r2StudioBannerKey(partnerSlug: string) {
  return `studios/${partnerSlug}/banner-800x400.webp`;
}

export function r2AudioKey(trackId: string, filename = 'master.mp3') {
  return `audio/${trackId}/${filename}`;
}
