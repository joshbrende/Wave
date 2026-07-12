export type ChartScoreInput = {
  plays: number;
  saves: number;
  completionRate: number; // 0..1
  shares: number;
  avgRating: number; // 0..5
  partnerQuality: number; // 0..1
};

export function computeChartScore(input: ChartScoreInput): number {
  const engagement =
    input.plays * 1 +
    input.saves * 5 +
    input.shares * 8 +
    input.completionRate * input.plays * 0.5;
  const quality =
    (input.avgRating / 5) * 40 + input.partnerQuality * 30;
  return engagement + quality;
}
