type ApiClientOptions = {
  baseUrl: string;
  getToken: () => Promise<string | null>;
};

type ApiErrorBody = {
  message?: string | string[];
  error?: string;
};

export class ApiHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiHttpError';
  }
}

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.replace(/\/$/, '');
}

function parseErrorMessage(body: string, fallback: string) {
  if (!body) {
    return fallback;
  }

  try {
    const parsed = JSON.parse(body) as ApiErrorBody;
    if (Array.isArray(parsed.message)) {
      return parsed.message.join(', ');
    }
    return parsed.message || parsed.error || body;
  } catch {
    return body;
  }
}

export function createApiClient(opts: ApiClientOptions) {
  return async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await opts.getToken();
    const headers = new Headers(init.headers);

    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const res = await fetch(`${normalizeBaseUrl(opts.baseUrl)}${path}`, {
      ...init,
      headers,
    });

    if (!res.ok) {
      const body = await res.text();
      const message = parseErrorMessage(body, res.statusText);
      throw new ApiHttpError(
        res.status === 429 ? message || 'Rate limit exceeded. Try again shortly.' : message,
        res.status,
      );
    }

    if (res.status === 204) {
      return undefined as T;
    }

    return res.json() as Promise<T>;
  };
}
