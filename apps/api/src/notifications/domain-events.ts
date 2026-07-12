export type DomainEvent =
  | { type: 'track.published'; trackId: string }
  | { type: 'track.contested'; trackId: string }
  | { type: 'chart.snapshot.ready'; chartSlug: string; snapshotId: string }
  | { type: 'commission.tba'; campaignId: string }
  | { type: 'commission.revealed'; campaignId: string };
