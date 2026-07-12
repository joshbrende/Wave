import { createApiClient } from '../src/api/client';

const fetchMock = jest.fn();

describe('createApiClient', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    globalThis.fetch = fetchMock;
  });

  test('builds URL and sends Clerk bearer token', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    });

    const api = createApiClient({
      baseUrl: 'https://api.example.test/',
      getToken: async () => 'clerk-token',
    });

    await expect(api('/v1/me')).resolves.toEqual({ ok: true });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/v1/me',
      expect.objectContaining({
        headers: expect.any(Headers),
      }),
    );
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer clerk-token');
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  test('omits Authorization when Clerk has no token', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 204,
      json: async () => undefined,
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

  test('throws parsed error message for non-2xx responses', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 403,
      statusText: 'Forbidden',
      text: async () => 'Creator role required',
    });

    const api = createApiClient({
      baseUrl: 'https://api.example.test',
      getToken: async () => 'clerk-token',
    });

    await expect(api('/v1/creator/tracks')).rejects.toThrow('Creator role required');
  });
});
