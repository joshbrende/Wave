import { useAuth } from '@clerk/clerk-expo';
import { useMemo } from 'react';

import { createApiClient } from './client';

type Api = ReturnType<typeof createApiClient>;

export type CommissionShortlistEntry = {
  id: string;
  displayName: string;
  sortOrder: number;
  preCommitted: boolean;
  declined: boolean;
};

export type CommissionCampaign = {
  id: string;
  trackId: string;
  status: string;
  declineOfferIndex: number;
  votingClosesAt: string | null;
  createdAt: string;
  updatedAt: string;
  shortlist: CommissionShortlistEntry[];
  tallies: Record<string, number>;
  winner?: { id: string; displayName: string };
};

export type BoostCheckoutResponse = {
  boostId: string;
  checkoutUrl: string;
  amountCents: number;
  weightAdd: number;
  status: string;
};

export function canShowWinner(campaign: Pick<CommissionCampaign, 'status' | 'winner'>) {
  return campaign.status === 'released' && Boolean(campaign.winner?.displayName);
}

export function isVotingOpen(campaign: Pick<CommissionCampaign, 'status'>) {
  return campaign.status === 'voting_open';
}

export function useCommissionApi() {
  const { getToken } = useAuth();
  const baseUrl = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

  return useMemo(() => createCommissionApi(createApiClient({ baseUrl, getToken })), [baseUrl, getToken]);
}

export function createCommissionApi(api: Api) {
  return {
    listActiveCampaigns: () => api<CommissionCampaign[]>('/v1/commission/campaigns/active'),
    getCampaign: (campaignId: string) =>
      api<CommissionCampaign>(`/v1/commission/campaigns/${encodeURIComponent(campaignId)}`),
    castVote: (campaignId: string, shortlistEntryId: string) =>
      api<CommissionCampaign>(`/v1/commission/campaigns/${encodeURIComponent(campaignId)}/votes`, {
        body: JSON.stringify({ shortlistEntryId }),
        method: 'POST',
      }),
    createBoost: (campaignId: string, shortlistEntryId: string, amountCents: number) =>
      api<BoostCheckoutResponse>(`/v1/commission/campaigns/${encodeURIComponent(campaignId)}/boosts`, {
        body: JSON.stringify({ amountCents, shortlistEntryId }),
        method: 'POST',
      }),
  };
}
