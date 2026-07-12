export type ClaimOutcome = 'attribute_to_partner_creator' | 'verify_claim' | 'contested';

export function nextClaimOutcome(input: {
  hasPartnerAttribution: boolean;
  existingVerifiedClaim: boolean;
}): ClaimOutcome {
  if (input.hasPartnerAttribution) return 'attribute_to_partner_creator';
  if (input.existingVerifiedClaim) return 'contested';
  return 'verify_claim';
}
