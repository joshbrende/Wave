import { createHmac, timingSafeEqual } from 'node:crypto';

export function mediaSigningSecret(env: NodeJS.ProcessEnv = process.env) {
  return (
    env.MEDIA_SIGNING_SECRET?.trim() ||
    env.CLERK_SECRET_KEY?.trim() ||
    'wave-local-media-signing'
  );
}

export function signMediaObjectUrl(key: string, expiresSeconds: number, env = process.env) {
  const apiUrl = (env.API_PUBLIC_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  const exp = Math.floor(Date.now() / 1000) + expiresSeconds;
  const sig = createHmac('sha256', mediaSigningSecret(env))
    .update(`${key}:${exp}`)
    .digest('hex');
  const params = new URLSearchParams({
    key,
    exp: String(exp),
    sig,
  });
  return `${apiUrl}/v1/media/object?${params.toString()}`;
}

export function verifyMediaObjectSignature(
  key: string,
  exp: string,
  sig: string,
  env = process.env,
): boolean {
  const expiresAt = Number(exp);
  if (!key || !sig || !Number.isFinite(expiresAt)) return false;
  if (expiresAt * 1000 < Date.now()) return false;
  const expected = createHmac('sha256', mediaSigningSecret(env))
    .update(`${key}:${exp}`)
    .digest('hex');
  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
  } catch {
    return false;
  }
}

export function contentTypeForKey(key: string) {
  if (key.endsWith('.png')) return 'image/png';
  if (key.endsWith('.jpg') || key.endsWith('.jpeg')) return 'image/jpeg';
  if (key.endsWith('.mp3')) return 'audio/mpeg';
  return 'application/octet-stream';
}
