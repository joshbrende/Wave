import { snapshotServiceEndpoints } from '../../src/common/discovery/service-endpoints';

describe('snapshotServiceEndpoints', () => {
  it('reports all dependencies unconfigured when env is empty', () => {
    expect(snapshotServiceEndpoints({})).toEqual({
      postgres: { configured: false },
      redis: { configured: false },
      publicApi: { configured: false },
      mediaCdn: { configured: false },
    });
  });

  it('reports configured when env vars are non-empty after trim', () => {
    const env = {
      DATABASE_URL: 'postgresql://user:secret@host/db',
      REDIS_URL: 'redis://localhost:6380',
      API_PUBLIC_URL: 'http://localhost:3000',
      MEDIA_CDN_BASE_URL: 'https://cdn.example.com',
    };

    expect(snapshotServiceEndpoints(env)).toEqual({
      postgres: { configured: true },
      redis: { configured: true },
      publicApi: { configured: true },
      mediaCdn: { configured: true },
    });
  });

  it('treats whitespace-only values as unconfigured', () => {
    expect(
      snapshotServiceEndpoints({
        DATABASE_URL: '   ',
        REDIS_URL: '\t',
        API_PUBLIC_URL: ' ',
        MEDIA_CDN_BASE_URL: '',
      }),
    ).toEqual({
      postgres: { configured: false },
      redis: { configured: false },
      publicApi: { configured: false },
      mediaCdn: { configured: false },
    });
  });

  it('never returns connection strings in the snapshot', () => {
    const snap = snapshotServiceEndpoints({
      DATABASE_URL: 'postgresql://user:s3cret@host/db',
      REDIS_URL: 'redis://:password@localhost:6379',
    });

    expect(JSON.stringify(snap)).not.toContain('postgresql://');
    expect(JSON.stringify(snap)).not.toContain('s3cret');
    expect(JSON.stringify(snap)).not.toContain('password');
  });
});
