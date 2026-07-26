export type ServiceEndpointSnapshot = {
  postgres: { configured: boolean };
  redis: { configured: boolean };
  publicApi: { configured: boolean };
  mediaCdn: { configured: boolean };
};

function present(raw: string | undefined): boolean {
  return Boolean(raw?.trim());
}

export function snapshotServiceEndpoints(
  env: NodeJS.ProcessEnv = process.env,
): ServiceEndpointSnapshot {
  return {
    postgres: { configured: present(env.DATABASE_URL) },
    redis: { configured: present(env.REDIS_URL) },
    publicApi: { configured: present(env.API_PUBLIC_URL) },
    mediaCdn: { configured: present(env.MEDIA_CDN_BASE_URL) },
  };
}
