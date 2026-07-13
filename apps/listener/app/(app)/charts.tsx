import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text } from 'react-native';

import { useListenerApi, type ChartResponse } from '../../src/api/listener';
import { BrandHeader, TrackCard } from '../../src/components/listener';
import { tokens } from '../../src/theme/tokens';

export default function ChartsScreen() {
  const listenerApi = useListenerApi();
  const [chart, setChart] = useState<ChartResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    listenerApi
      .getGlobalChart()
      .then((nextChart) => {
        if (!active) {
          return;
        }
        setChart(nextChart);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load chart');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [listenerApi]);

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.container}>
      <BrandHeader
        copy="Ranked by the latest Wavelength chart snapshot."
        eyebrow="Charts"
        title={chart?.chart.name ?? 'Global chart'}
      />

      {loading ? <ActivityIndicator color={tokens.colors.magenta} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!loading && !error && !chart?.snapshot.entries.length ? (
        <Text style={styles.empty}>No chart entries are available yet.</Text>
      ) : null}
      {chart?.snapshot.entries.map((entry) => (
        <TrackCard cta="Open chart track" key={entry.id} rank={entry.rank} track={entry.track} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: tokens.colors.charcoal,
    flex: 1,
  },
  content: {
    gap: tokens.space.md,
    padding: tokens.space.lg,
    paddingBottom: tokens.space.xl,
  },
  empty: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 15,
  },
  error: {
    color: tokens.colors.orange,
    fontFamily: tokens.fonts.body,
    fontSize: 15,
  },
});
