import { describe, it, expect } from 'vitest';
import { computeChartScore } from '../../src/charts/chart-score';

describe('computeChartScore', () => {
  it('weights engagement and quality', () => {
    const score = computeChartScore({
      plays: 100,
      saves: 10,
      completionRate: 0.8,
      shares: 5,
      avgRating: 4.5,
      partnerQuality: 0.7,
    });
    expect(score).toBeGreaterThan(0);
  });

  it('is higher when completion and rating improve with same plays', () => {
    const low = computeChartScore({
      plays: 100, saves: 0, completionRate: 0.2, shares: 0, avgRating: 2, partnerQuality: 0,
    });
    const high = computeChartScore({
      plays: 100, saves: 0, completionRate: 0.9, shares: 0, avgRating: 5, partnerQuality: 0,
    });
    expect(high).toBeGreaterThan(low);
  });
});
