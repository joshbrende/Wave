import { auth } from '@clerk/nextjs/server';
import { createApiClient, getApiBaseUrl } from './api';

export type MeUser = {
  id: string;
  clerkUserId: string;
  email: string | null;
  displayName: string | null;
  roles: string[];
};

export async function createServerApiClient() {
  const { getToken } = await auth();

  return createApiClient({
    baseUrl: getApiBaseUrl(),
    getToken: () => getToken(),
  });
}

export async function fetchMe() {
  const api = await createServerApiClient();
  return api<MeUser>('/v1/me');
}

export async function requireAdminUser() {
  try {
    const me = await fetchMe();
    if (!me.roles.includes('ADMIN')) {
      return null;
    }

    return me;
  } catch {
    return null;
  }
}
