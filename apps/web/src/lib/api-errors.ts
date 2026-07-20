export type ApiErrorKind = 'offline' | 'auth' | 'config' | 'unknown';

export class ApiUnavailableError extends Error {
  readonly kind: ApiErrorKind;

  constructor(message: string, kind: ApiErrorKind = 'unknown') {
    super(message);
    this.name = 'ApiUnavailableError';
    this.kind = kind;
  }
}

export function classifyApiError(error: unknown): {
  kind: ApiErrorKind;
  title: string;
  message: string;
  developerHint?: string;
} {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();

  if (
    error instanceof ApiUnavailableError ||
    lower.includes('fetch failed') ||
    lower.includes('econnrefused') ||
    lower.includes('network') ||
    lower.includes('failed to fetch')
  ) {
    return {
      kind: 'offline',
      title: 'Wave sync is temporarily unavailable',
      message:
        'Your sign-in is active, but we could not reach the Wave backend. Saves, creator tools, and role sync will appear once the connection is restored.',
      developerHint:
        'Start PostgreSQL, then run the API (`npm run start:dev` in apps/api). Confirm NEXT_PUBLIC_API_URL points to http://localhost:3000 and Clerk keys match between web and API.',
    };
  }

  if (lower.includes('unauthorized') || lower.includes('missing bearer')) {
    return {
      kind: 'auth',
      title: 'Session could not be verified',
      message: 'Sign out and sign back in to refresh your Wave session.',
    };
  }

  if (lower.includes('clerk_secret_key') || lower.includes('not configured')) {
    return {
      kind: 'config',
      title: 'Wave backend is not fully configured',
      message:
        'Authentication keys on the API need to match your Clerk application before profile sync can complete.',
      developerHint:
        'Copy CLERK_SECRET_KEY and CLERK_PUBLISHABLE_KEY into apps/api/.env (or the repo root .env). Restart the Nest server after updating.',
    };
  }

  return {
    kind: 'unknown',
    title: 'Something went wrong',
    message: raw || 'We could not load your Wave profile right now. Please try again.',
  };
}

export function isApiUnavailable(error: unknown) {
  return classifyApiError(error).kind === 'offline';
}
