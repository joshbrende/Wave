export type ShortlistEntry = {
  id: string;
  displayName: string;
  sortOrder: number;
  preCommitted: boolean;
  declined: boolean;
  invitedAt?: string | null;
};

export type AdminCampaign = {
  id: string;
  trackId: string;
  status: string;
  declineOfferIndex: number;
  votingClosesAt: string | null;
  createdAt: string;
  updatedAt: string;
  shortlist: ShortlistEntry[];
  tallies: Record<string, number>;
  winnerShortlistId?: string | null;
  winner?: { id: string; displayName: string };
};

export type ContestedClaim = {
  id: string;
  status: string;
  userId: string;
  createdAt: string;
  user: {
    id: string;
    displayName: string | null;
    email: string | null;
  };
};

export type ContestedTrack = {
  id: string;
  title: string;
  status: string;
  updatedAt: string;
  claims: ContestedClaim[];
};

export type PartnerSummary = {
  id: string;
  name: string;
  slug: string;
  ingestJobCount: number;
};
