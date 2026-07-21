export const WAVE_ROLES = [
  'LISTENER',
  'CREATOR',
  'SUBSCRIBER',
  'PARTNER',
  'ADMIN',
  'ARTIST_PORTAL',
] as const;

export type WaveRole = (typeof WAVE_ROLES)[number];

export type RoleMeta = {
  label: string;
  description: string;
  tone: 'default' | 'primary' | 'success' | 'warning' | 'muted';
};

export const ROLE_META: Record<WaveRole, RoleMeta> = {
  LISTENER: {
    label: 'Listener',
    description: 'Save tracks, follow creators, vote on commissions',
    tone: 'default',
  },
  CREATOR: {
    label: 'Creator',
    description: 'Upload or claim AI tracks, publish catalog, view studio analytics',
    tone: 'primary',
  },
  SUBSCRIBER: {
    label: 'Subscriber',
    description: 'Boost commission campaigns with weighted votes',
    tone: 'success',
  },
  PARTNER: {
    label: 'Partner',
    description: 'Ingest tracks from an AI music studio integration',
    tone: 'warning',
  },
  ADMIN: {
    label: 'Admin',
    description: 'Manage commissions, charts, and platform operations',
    tone: 'warning',
  },
  ARTIST_PORTAL: {
    label: 'Artist portal',
    description: 'Respond to commission shortlists and production workflows',
    tone: 'muted',
  },
};

export function isCreator(roles: string[]) {
  return roles.includes('CREATOR') || roles.includes('ADMIN');
}

export function hasRole(roles: string[], role: WaveRole) {
  return roles.includes(role);
}

export function sortRoles(roles: string[]): WaveRole[] {
  const order = new Map(WAVE_ROLES.map((role, index) => [role, index]));
  return [...roles]
    .filter((role): role is WaveRole => WAVE_ROLES.includes(role as WaveRole))
    .sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99));
}
