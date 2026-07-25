/** True when TRUST_PROXY is "true" or "1". */
export function shouldTrustProxy(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const v = env.TRUST_PROXY;
  return v === 'true' || v === '1';
}

/**
 * When shouldTrustProxy(env), set Express trust proxy to 1 hop.
 * expressApp must be the raw Express instance (app.getHttpAdapter().getInstance()).
 */
export function applyTrustProxy(
  expressApp: { set: (key: string, value: unknown) => void },
  env: NodeJS.ProcessEnv = process.env,
): void {
  if (shouldTrustProxy(env)) {
    expressApp.set('trust proxy', 1);
  }
}
