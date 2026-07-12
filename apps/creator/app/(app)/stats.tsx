import { useAuth } from '@clerk/clerk-expo';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { createApiClient } from '../../src/api/client';
import { CreatorStats, getCreatorStats } from '../../src/api/creator';
import { tokens } from '../../src/theme/tokens';

export default function StatsScreen() {
  const { getToken } = useAuth();
  const [stats, setStats] = useState<CreatorStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const api = useMemo(
    () =>
      createApiClient({
        baseUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000',
        getToken,
      }),
    [getToken],
  );

  const loadStats = useCallback(async () => {
    setLoading(true);
    setMessage(null);

    try {
      setStats(await getCreatorStats(api));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load stats.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Stats</Text>
      <Text style={styles.copy}>A clean read on your plays and published catalog.</Text>

      <View style={styles.section}>
        {loading ? <ActivityIndicator color={tokens.colors.magenta} /> : null}
        {message ? <Text style={styles.message}>{message}</Text> : null}

        {!loading && stats ? (
          <>
            <View style={styles.metric}>
              <Text style={styles.value}>{stats.plays7d.toLocaleString()}</Text>
              <Text style={styles.label}>plays in the last 7 days</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.metricRow}>
              <View style={styles.metric}>
                <Text style={styles.value}>{stats.trackCount.toLocaleString()}</Text>
                <Text style={styles.label}>tracks</Text>
              </View>
              <View style={styles.metric}>
                <Text style={styles.value}>{stats.publishedCount.toLocaleString()}</Text>
                <Text style={styles.label}>published</Text>
              </View>
            </View>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: tokens.colors.charcoal,
    flex: 1,
    gap: tokens.space.sm,
    padding: tokens.space.lg,
    paddingTop: tokens.space.xl,
  },
  copy: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 16,
    lineHeight: 24,
  },
  divider: {
    backgroundColor: tokens.colors.purple,
    height: 1,
    opacity: 0.7,
  },
  label: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.display,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  message: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.body,
    fontSize: 14,
    lineHeight: 20,
  },
  metric: {
    gap: tokens.space.xs,
  },
  metricRow: {
    flexDirection: 'row',
    gap: tokens.space.xl,
    justifyContent: 'space-between',
  },
  section: {
    backgroundColor: '#242424',
    borderColor: tokens.colors.magenta,
    borderRadius: 24,
    borderWidth: 1,
    gap: tokens.space.md,
    padding: tokens.space.lg,
  },
  title: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 32,
    fontWeight: '800',
  },
  value: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 36,
    fontWeight: '900',
  },
});
