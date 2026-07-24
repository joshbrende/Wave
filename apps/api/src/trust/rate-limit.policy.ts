import type { RateLimitMetadata } from './rate-limit.guard';

function normalizePath(path: string): string {
  return path
    .split('?')[0]
    .replace(/^\/+/, '')
    .replace(/^v1\//, '');
}

export function resolveRateLimitPolicy(
  method: string,
  path: string,
): RateLimitMetadata | 'exempt' {
  const m = method.toUpperCase();
  const p = normalizePath(path);

  if (m === 'GET' && (p === 'health' || p.startsWith('health/'))) {
    return 'exempt';
  }
  if (m === 'GET' && (p === 'media/object' || p.startsWith('media/object/'))) {
    return 'exempt';
  }

  if (p === 'admin' || p.startsWith('admin/')) {
    if (m === 'GET') {
      return {
        limit: 120,
        windowSec: 60,
        keyPrefix: 'tier:adminRead',
        identityMode: 'admin',
      };
    }
    return {
      limit: 30,
      windowSec: 60,
      keyPrefix: 'tier:adminMut',
      identityMode: 'admin',
    };
  }

  if (m === 'GET') {
    return { limit: 300, windowSec: 60, keyPrefix: 'tier:read' };
  }

  return { limit: 60, windowSec: 60, keyPrefix: 'tier:write' };
}
