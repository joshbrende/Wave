import { RequestIdMiddleware, normalizeRequestId } from '../../src/common/middleware/request-id.middleware';

describe('normalizeRequestId', () => {
  it('accepts safe ids', () => {
    expect(normalizeRequestId('abc-123')).toBe('abc-123');
  });
  it('rejects empty, too long, bad charset', () => {
    expect(normalizeRequestId('')).toBeUndefined();
    expect(normalizeRequestId('x'.repeat(129))).toBeUndefined();
    expect(normalizeRequestId('bad id')).toBeUndefined();
    expect(normalizeRequestId('evil\n')).toBeUndefined();
  });
});

describe('RequestIdMiddleware', () => {
  it('echoes valid inbound header', () => {
    const mw = new RequestIdMiddleware();
    const req = { headers: { 'x-request-id': 'client-id-1' } } as any;
    const headers: Record<string, string> = {};
    const res = { setHeader: (k: string, v: string) => { headers[k] = v; } } as any;
    mw.use(req, res, () => undefined);
    expect(headers['X-Request-Id']).toBe('client-id-1');
    expect(req.requestId).toBe('client-id-1');
  });

  it('generates UUID when missing/invalid', () => {
    const mw = new RequestIdMiddleware();
    const req = { headers: { 'x-request-id': 'not valid' } } as any;
    const headers: Record<string, string> = {};
    const res = { setHeader: (k: string, v: string) => { headers[k] = v; } } as any;
    mw.use(req, res, () => undefined);
    expect(headers['X-Request-Id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });
});
