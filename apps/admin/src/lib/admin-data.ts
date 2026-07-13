import { createServerApiClient } from './auth';
import type {
  AdminCampaign,
  ContestedTrack,
  PartnerSummary,
} from './types';

export async function fetchAdminCampaigns() {
  const api = await createServerApiClient();
  return api<AdminCampaign[]>('/v1/admin/commission/campaigns');
}

export async function fetchAdminCampaign(id: string) {
  const api = await createServerApiClient();
  return api<AdminCampaign>(`/v1/admin/commission/campaigns/${id}`);
}

export async function fetchContestedClaims() {
  const api = await createServerApiClient();
  return api<ContestedTrack[]>('/v1/admin/claims/contested');
}

export async function fetchPartners() {
  const api = await createServerApiClient();
  return api<PartnerSummary[]>('/v1/admin/partners');
}
