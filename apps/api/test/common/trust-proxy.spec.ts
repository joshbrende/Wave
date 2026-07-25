import express from 'express';
import request from 'supertest';
import { applyTrustProxy, shouldTrustProxy } from '../../src/common/security/trust-proxy';

describe('shouldTrustProxy', () => {
  it('is false when unset', () => {
    expect(shouldTrustProxy({})).toBe(false);
  });
  it('is false when false', () => {
    expect(shouldTrustProxy({ TRUST_PROXY: 'false' })).toBe(false);
  });
  it('is true for true and 1', () => {
    expect(shouldTrustProxy({ TRUST_PROXY: 'true' })).toBe(true);
    expect(shouldTrustProxy({ TRUST_PROXY: '1' })).toBe(true);
  });
});

describe('applyTrustProxy + req.ip', () => {
  it('ignores X-Forwarded-For when trust disabled', async () => {
    const app = express();
    applyTrustProxy(app, {});
    app.get('/ip', (req, res) => res.json({ ip: req.ip }));
    const res = await request(app)
      .get('/ip')
      .set('X-Forwarded-For', '203.0.113.10');
    expect(res.body.ip).not.toBe('203.0.113.10');
  });

  it('uses X-Forwarded-For client when trust proxy is 1', async () => {
    const app = express();
    applyTrustProxy(app, { TRUST_PROXY: 'true' });
    app.get('/ip', (req, res) => res.json({ ip: req.ip }));
    const res = await request(app)
      .get('/ip')
      .set('X-Forwarded-For', '203.0.113.10');
    expect(res.body.ip).toBe('203.0.113.10');
  });
});
