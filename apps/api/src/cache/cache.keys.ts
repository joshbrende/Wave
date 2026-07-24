/**
 * Build a stable HTTP response cache key.
 * Format: cache:http:{method}:{normalizedPath}?{sortedQuery}
 */
export function buildCacheKey(
  method: string,
  path: string,
  query?: Record<string, unknown>,
): string {
  const normalizedPath = normalizePath(path);
  const queryString = serializeQuery(query);
  return queryString
    ? `cache:http:${method.toUpperCase()}:${normalizedPath}?${queryString}`
    : `cache:http:${method.toUpperCase()}:${normalizedPath}`;
}

/**
 * Expand tag templates like `catalog:track:{id}` using route params.
 * Unresolved placeholders are left intact.
 */
export function expandTags(
  tags: string[],
  params: Record<string, string | undefined>,
): string[] {
  return tags.map((tag) =>
    tag.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) => {
      const value = params[name];
      return value === undefined ? match : value;
    }),
  );
}

function normalizePath(path: string): string {
  const withoutQuery = path.split('?')[0] ?? path;
  if (!withoutQuery || withoutQuery === '/') {
    return '/';
  }
  const withLeading = withoutQuery.startsWith('/')
    ? withoutQuery
    : `/${withoutQuery}`;
  return withLeading.replace(/\/+$/, '') || '/';
}

function serializeQuery(query?: Record<string, unknown>): string {
  if (!query) {
    return '';
  }

  const entries: Array<[string, string]> = [];
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) {
      continue;
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item === undefined || item === null) {
          continue;
        }
        entries.push([key, String(item)]);
      }
      continue;
    }
    entries.push([key, String(value)]);
  }

  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return entries
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
}
