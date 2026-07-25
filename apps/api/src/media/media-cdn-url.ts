export function normalizeMediaCdnBase(
  raw: string | undefined,
): string | undefined {
  if (raw == null) return undefined;
  const trimmed = raw.trim().replace(/\/+$/, '');
  return trimmed.length > 0 ? trimmed : undefined;
}

export function shouldUseMediaCdnBase(
  cdnBase: string | undefined,
  urlOrScheme?: string,
): boolean {
  if (!normalizeMediaCdnBase(cdnBase)) return false;
  if (urlOrScheme?.startsWith('memory:')) return false;
  return true;
}
