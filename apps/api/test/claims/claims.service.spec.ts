import { describe, it, expect } from 'vitest';
import { nextClaimOutcome } from '../../src/claims/claims.service';

describe('nextClaimOutcome', () => {
  it('partner preattribution beats unverified claim → attribute_to_partner_creator', () => {
    const outcome = nextClaimOutcome({
      hasPartnerAttribution: true,
      existingVerifiedClaim: false,
    });
    expect(outcome).toBe('attribute_to_partner_creator');
  });

  it('first verified claim when no partner → verify_claim', () => {
    const outcome = nextClaimOutcome({
      hasPartnerAttribution: false,
      existingVerifiedClaim: false,
    });
    expect(outcome).toBe('verify_claim');
  });

  it('second verified claim → contested', () => {
    const outcome = nextClaimOutcome({
      hasPartnerAttribution: false,
      existingVerifiedClaim: true,
    });
    expect(outcome).toBe('contested');
  });
});
