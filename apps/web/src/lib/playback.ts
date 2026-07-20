/** Same-origin demo file (avoids CORS blocks from third-party CDNs). */
export const DEFAULT_DEMO_AUDIO_URL = '/demo/preview.mp3';

export function getDemoAudioUrl() {
  return process.env.NEXT_PUBLIC_DEMO_AUDIO_URL?.trim() || DEFAULT_DEMO_AUDIO_URL;
}

/** Nest in-memory storage returns memory:// — not usable in <audio>. */
export function isBrowserPlayableUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  if (url.startsWith('memory:')) return false;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function resolvePlayableUrl(signedUrl: string | null | undefined) {
  if (isBrowserPlayableUrl(signedUrl)) {
    return { url: signedUrl, source: 'api' as const };
  }
  return { url: getDemoAudioUrl(), source: 'demo' as const };
}

/** Same-origin / relative media is safe for Web Audio analysis. */
export function canUseCorsAudio(url: string) {
  if (url.startsWith('/')) return true;
  try {
    if (typeof window === 'undefined') return false;
    return new URL(url, window.location.origin).origin === window.location.origin;
  } catch {
    return false;
  }
}
