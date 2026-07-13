import { Link } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useListenerApi, type ChartEntry } from '../../src/api/listener';
import { BrandHeader, TrackCard } from '../../src/components/listener';
import { tokens } from '../../src/theme/tokens';

export default function HomeScreen() {
  const listenerApi = useListenerApi();
  const heroMotion = useRef(new Animated.Value(0)).current;
  const [entries, setEntries] = useState<ChartEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    listenerApi
      .getGlobalChart()
      .then((chart) => {
        if (!active) {
          return;
        }
        setEntries(chart.snapshot.entries.slice(0, 5));
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load global chart');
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

  useEffect(() => {
    Animated.timing(heroMotion, {
      duration: 700,
      toValue: 1,
      useNativeDriver: true,
    }).start();
  }, [heroMotion]);

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.container}>
      <Animated.View
        style={[
          styles.hero,
          {
            opacity: heroMotion,
            transform: [
              {
                translateY: heroMotion.interpolate({
                  inputRange: [0, 1],
                  outputRange: [18, 0],
                }),
              },
            ],
          },
        ]}
      >
        <Text style={styles.kicker}>Wavelength Listener</Text>
        <Text style={styles.brand}>Wavelength</Text>
        <Text style={styles.headline}>AI music discovery with creator signals.</Text>
        <Text style={styles.copy}>Browse tracks, follow verified creators, and catch global chart movement as it happens.</Text>
        <View style={styles.heroActions}>
          <Link asChild href="/(app)/browse">
            <Pressable style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}>
              <Text style={styles.ctaText}>Browse tracks</Text>
            </Pressable>
          </Link>
          <Link asChild href="/(app)/commission">
            <Pressable style={({ pressed }) => [styles.ctaSecondary, pressed && styles.ctaPressed]}>
              <Text style={styles.ctaSecondaryText}>Commission votes</Text>
            </Pressable>
          </Link>
        </View>
      </Animated.View>

      <View style={styles.section}>
        <BrandHeader
          copy="The latest global chart snapshot, trimmed to the first five tracks."
          eyebrow="Below the fold"
          title="Top 5 right now"
        />

        {loading ? <ActivityIndicator color={tokens.colors.magenta} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {!loading && !error && entries.length === 0 ? (
          <Text style={styles.empty}>No chart entries are available yet.</Text>
        ) : null}
        {entries.map((entry) => (
          <TrackCard cta="Play chart track" key={entry.id} rank={entry.rank} track={entry.track} />
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  brand: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 58,
    fontWeight: '900',
    letterSpacing: -2,
  },
  container: {
    backgroundColor: tokens.colors.charcoal,
    flex: 1,
  },
  content: {
    padding: tokens.space.lg,
    paddingBottom: tokens.space.xl,
  },
  copy: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 17,
    lineHeight: 26,
  },
  cta: {
    alignItems: 'center',
    backgroundColor: tokens.colors.magenta,
    borderRadius: 16,
    paddingHorizontal: tokens.space.lg,
    paddingVertical: tokens.space.md,
  },
  ctaSecondary: {
    alignItems: 'center',
    borderColor: tokens.colors.yellow,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: tokens.space.lg,
    paddingVertical: tokens.space.md,
  },
  ctaSecondaryText: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.body,
    fontSize: 16,
    fontWeight: '800',
  },
  heroActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space.sm,
    marginTop: tokens.space.md,
  },
  ctaPressed: {
    transform: [{ scale: 0.98 }],
  },
  ctaText: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.body,
    fontSize: 16,
    fontWeight: '800',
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
  headline: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.8,
    lineHeight: 36,
  },
  hero: {
    gap: tokens.space.md,
    minHeight: 520,
    paddingTop: tokens.space.xl,
  },
  section: {
    gap: tokens.space.md,
  },
  kicker: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.body,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
});
