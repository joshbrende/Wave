/**
 * Wave share-card layouts expressed as Satori element trees.
 *
 * These are plain objects (not JSX) so the file compiles under the API's
 * CommonJS tsconfig and Vitest without a JSX runtime or React dependency.
 * Satori consumes the same `{ type, props: { style, children } }` shape that
 * React elements expose.
 *
 * Palette is Wave-only: dark #0A0810, purple #C44DFF, white. No third-party
 * (e.g. Spotify) marks or copy are permitted here.
 */

export const WAVE_DARK = '#0A0810';
export const WAVE_PURPLE = '#C44DFF';
export const WAVE_WHITE = '#FFFFFF';
export const WAVE_MUTED = '#B7A8C9';

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;

export type ShareMetric = 'totalStreams' | 'totalVotes' | 'monthlyListeners';

export const METRIC_LABELS: Record<ShareMetric, string> = {
  totalStreams: 'TOTAL STREAMS',
  totalVotes: 'TOTAL VOTES',
  monthlyListeners: 'MONTHLY LISTENERS',
};

export type SatoriNode = {
  type: string;
  props: {
    style?: Record<string, unknown>;
    children?: SatoriNode | string | Array<SatoriNode | string>;
  };
};

function el(
  type: string,
  style: Record<string, unknown>,
  children?: SatoriNode | string | Array<SatoriNode | string>,
): SatoriNode {
  return { type, props: { style, children } };
}

function formatValue(value: number): string {
  return new Intl.NumberFormat('en-US').format(Math.max(0, Math.trunc(value)));
}

function monogram(title: string): string {
  const first = title.trim().charAt(0);
  return (first || 'W').toUpperCase();
}

function wordmark(): SatoriNode {
  return el(
    'div',
    {
      display: 'flex',
      alignItems: 'center',
      fontSize: 40,
      fontWeight: 700,
      letterSpacing: 8,
      color: WAVE_PURPLE,
    },
    'WAVE',
  );
}

function coverCircle(title: string, diameter: number): SatoriNode {
  return el(
    'div',
    {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: diameter,
      height: diameter,
      borderRadius: diameter,
      backgroundColor: WAVE_PURPLE,
      color: WAVE_DARK,
      fontSize: Math.round(diameter * 0.45),
      fontWeight: 700,
    },
    monogram(title),
  );
}

function listenOnWave(): SatoriNode {
  return el(
    'div',
    {
      display: 'flex',
      alignItems: 'center',
      fontSize: 28,
      fontWeight: 700,
      letterSpacing: 6,
      color: WAVE_WHITE,
    },
    'LISTEN ON WAVE',
  );
}

export type ShareCardInput = {
  metric: ShareMetric;
  value: number;
  title: string;
};

export function milestoneTemplate({ metric, value, title }: ShareCardInput): SatoriNode {
  return el(
    'div',
    {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      padding: 72,
      backgroundColor: WAVE_DARK,
      fontFamily: 'Space Mono',
    },
    [
      el('div', { display: 'flex', justifyContent: 'space-between', alignItems: 'center' }, [
        wordmark(),
        coverCircle(title, 120),
      ]),
      el('div', { display: 'flex', flexDirection: 'column' }, [
        el(
          'div',
          { display: 'flex', color: WAVE_WHITE, fontSize: 200, fontWeight: 700, lineHeight: 1 },
          formatValue(value),
        ),
        el(
          'div',
          {
            display: 'flex',
            marginTop: 12,
            color: WAVE_PURPLE,
            fontSize: 40,
            fontWeight: 700,
            letterSpacing: 6,
          },
          METRIC_LABELS[metric],
        ),
      ]),
      listenOnWave(),
    ],
  );
}

export function trackSpotlightTemplate({ metric, value, title }: ShareCardInput): SatoriNode {
  return el(
    'div',
    {
      display: 'flex',
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      padding: 72,
      alignItems: 'center',
      backgroundColor: WAVE_DARK,
      fontFamily: 'Space Mono',
    },
    [
      coverCircle(title, 320),
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          marginLeft: 64,
          height: 320,
          flex: 1,
        },
        [
          wordmark(),
          el('div', { display: 'flex', flexDirection: 'column' }, [
            el(
              'div',
              {
                display: 'flex',
                color: WAVE_WHITE,
                fontSize: 64,
                fontWeight: 700,
                lineHeight: 1.05,
              },
              title,
            ),
            el(
              'div',
              { display: 'flex', alignItems: 'flex-end', marginTop: 24 },
              [
                el(
                  'div',
                  { display: 'flex', color: WAVE_PURPLE, fontSize: 96, fontWeight: 700, lineHeight: 1 },
                  formatValue(value),
                ),
                el(
                  'div',
                  {
                    display: 'flex',
                    marginLeft: 20,
                    marginBottom: 14,
                    color: WAVE_MUTED,
                    fontSize: 28,
                    fontWeight: 700,
                    letterSpacing: 4,
                  },
                  METRIC_LABELS[metric],
                ),
              ],
            ),
          ]),
          listenOnWave(),
        ],
      ),
    ],
  );
}
