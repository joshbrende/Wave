import { ApiHttpError, createApiClient } from '../src/api/client';

const fetchMock = jest.fn();

describe('createApiClient', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    globalThis.fetch = fetchMock;
  });

  test('builds URL and sends Clerk bearer token', async () => {
    fetchMock.mockResolvedValue({
      json: async () => ({ ok: true }),
      ok: true,
      status: 200,
    });

    const api = createApiClient({
      baseUrl: 'https://api.example.test/',
      getToken: async () => 'listener-token',
    });

    await expect(api('/v1/catalog/tracks')).resolves.toEqual({ ok: true });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/v1/catalog/tracks',
      expect.objectContaining({
        headers: expect.any(Headers),
      }),
    );
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer listener-token');
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  test('omits Authorization when Clerk has no token', async () => {
    fetchMock.mockResolvedValue({
      json: async () => undefined,
      ok: true,
      status: 204,
    });

    const api = createApiClient({
      baseUrl: 'https://api.example.test',
      getToken: async () => null,
    });

    await expect(api('/v1/ping')).resolves.toBeUndefined();

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Headers;
    expect(headers.has('Authorization')).toBe(false);
  });

  test('throws parsed API error messages', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 403,
      statusText: 'Forbidden',
      text: async () => JSON.stringify({ message: ['Listener role required'] }),
    });

    const api = createApiClient({
      baseUrl: 'https://api.example.test',
      getToken: async () => 'listener-token',
    });

    await expect(api('/v1/listener/saves')).rejects.toThrow('Listener role required');
  });

  test('throws ApiHttpError with status 429 and friendly fallback', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 429,
      statusText: '',
      text: async () => '',
    });

    const api = createApiClient({
      baseUrl: 'https://api.example.test',
      getToken: async () => 'listener-token',
    });

    const err = await api('/v1/listener/shares').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiHttpError);
    expect(err).toMatchObject({
      name: 'ApiHttpError',
      status: 429,
      message: 'Rate limit exceeded. Try again shortly.',
    });
  });

  test('keeps API 429 message when present', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 429,
      statusText: 'Too Many Requests',
      text: async () => JSON.stringify({ message: 'Rate limit exceeded' }),
    });

    const api = createApiClient({
      baseUrl: 'https://api.example.test',
      getToken: async () => 'listener-token',
    });

    const err = await api('/v1/commission/campaigns/c1/votes').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiHttpError);
    expect(err).toMatchObject({
      status: 429,
      message: 'Rate limit exceeded',
    });
  });
});
