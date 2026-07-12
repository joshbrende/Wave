export type ApiClient = <T>(path: string, init?: RequestInit) => Promise<T>;

export type CreatorProfile = {
  id: string;
  userId: string;
  bio: string | null;
  dayJob: string | null;
  verified: boolean;
};

export type CurrentUser = {
  id: string;
  displayName: string | null;
  email: string | null;
  creatorProfile: CreatorProfile | null;
};

export type CreatorProfilePayload = {
  bio?: string;
  dayJob?: string;
};

export function getMe(api: ApiClient) {
  return api<CurrentUser>('/v1/me');
}

export function upsertCreatorProfile(api: ApiClient, payload: CreatorProfilePayload) {
  return api<CreatorProfile>('/v1/me/creator-profile', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCreatorProfile(api: ApiClient, payload: CreatorProfilePayload) {
  return api<CreatorProfile>('/v1/me/creator-profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
