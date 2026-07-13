import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text } from 'react-native';

import { useListenerApi, type CatalogTrack } from '../../src/api/listener';
import { BrandHeader, TrackCard } from '../../src/components/listener';
import { tokens } from '../../src/theme/tokens';

export default function LibraryScreen() {
  const listenerApi = useListenerApi();
  const [tracks, setTracks] = useState<CatalogTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);

    listenerApi
      .listSaves()
      .then(async (saves) => {
        const savedTracks = await Promise.all(
          saves.map((save) => listenerApi.getTrack(save.trackId)),
        );

        if (!active) {
          return;
        }

        setTracks(savedTracks);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load saved tracks');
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
        copy="Tracks saved from the player appear here for quick replay."
        eyebrow="Library"
        title="Saved tracks"
      />

      {loading ? <ActivityIndicator color={tokens.colors.magenta} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!loading && !error && tracks.length === 0 ? (
        <Text style={styles.empty}>Save tracks from the player to build your library.</Text>
      ) : null}
      {tracks.map((track) => (
        <TrackCard cta="Replay saved track" key={track.id} track={track} />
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
