import { useAuth } from '@clerk/clerk-expo';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { createApiClient } from '../../src/api/client';
import { CreatorTrack, getCreatorTracks, publishTrack } from '../../src/api/creator';
import { TrackRow } from '../../src/components/TrackRow';
import { tokens } from '../../src/theme/tokens';

export default function LibraryScreen() {
  const { getToken } = useAuth();
  const [tracks, setTracks] = useState<CreatorTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const api = useMemo(
    () =>
      createApiClient({
        baseUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000',
        getToken,
      }),
    [getToken],
  );

  const loadTracks = useCallback(async () => {
    setLoading(true);
    setMessage(null);

    try {
      setTracks(await getCreatorTracks(api));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load library.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void loadTracks();
  }, [loadTracks]);

  async function onPublish(trackId: string) {
    if (publishingId) {
      return;
    }

    setPublishingId(trackId);
    setMessage(null);

    try {
      const published = await publishTrack(api, trackId);
      setTracks((current) =>
        current.map((track) =>
          track.id === trackId
            ? { ...track, status: published.status, aiOrigin: published.aiOrigin }
            : track,
        ),
      );
      setMessage('Track published. It now carries the Wavelength AI-origin badge.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not publish track.');
    } finally {
      setPublishingId(null);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Library</Text>
      <Text style={styles.copy}>Review your attributed tracks and publish what is ready for listeners.</Text>

      {loading ? <ActivityIndicator color={tokens.colors.magenta} /> : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}

      {!loading && tracks.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No claimed tracks yet</Text>
          <Text style={styles.copy}>
            Start in Claims. Wavelength is sound-first, not fake-artist cosplay.
          </Text>
        </View>
      ) : null}

      {tracks.map((track) => (
        <TrackRow
          actionLabel={track.status === 'ATTRIBUTED' ? 'Publish' : undefined}
          actionLoading={publishingId === track.id}
          key={track.id}
          onAction={track.status === 'ATTRIBUTED' ? () => onPublish(track.id) : undefined}
          track={track}
        />
      ))}
    </ScrollView>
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
  empty: {
    backgroundColor: '#242424',
    borderColor: tokens.colors.purple,
    borderRadius: 20,
    borderWidth: 1,
    gap: tokens.space.sm,
    padding: tokens.space.lg,
  },
  emptyTitle: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 20,
    fontWeight: '800',
  },
  message: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.body,
    fontSize: 14,
    lineHeight: 20,
  },
  title: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 32,
    fontWeight: '800',
  },
});
