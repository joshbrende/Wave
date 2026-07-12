import { useAuth } from '@clerk/clerk-expo';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { createApiClient } from '../../src/api/client';
import { claimTrack, CreatorTrack, getCreatorInbox } from '../../src/api/creator';
import { TrackRow } from '../../src/components/TrackRow';
import { tokens } from '../../src/theme/tokens';

export default function ClaimsScreen() {
  const { getToken } = useAuth();
  const [tracks, setTracks] = useState<CreatorTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const api = useMemo(
    () =>
      createApiClient({
        baseUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000',
        getToken,
      }),
    [getToken],
  );

  const loadInbox = useCallback(async () => {
    setLoading(true);
    setMessage(null);

    try {
      setTracks(await getCreatorInbox(api));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load claim inbox.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  async function onClaim(trackId: string) {
    if (claimingId) {
      return;
    }

    setClaimingId(trackId);
    setMessage(null);

    try {
      const result = await claimTrack(api, trackId);
      setTracks((current) => current.filter((track) => track.id !== trackId));
      setMessage(
        result.status === 'verified'
          ? 'Claim verified. The track moved into your library.'
          : 'Claim submitted. Wavelength will resolve attribution.',
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not claim track.');
    } finally {
      setClaimingId(null);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Claims</Text>
      <Text style={styles.copy}>
        Find recent unclaimed tracks and attach your creator identity when the sound is yours.
      </Text>

      {loading ? <ActivityIndicator color={tokens.colors.magenta} /> : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}

      {!loading && tracks.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Inbox is clear</Text>
          <Text style={styles.copy}>
            No loose tracks right now. When they arrive, claim the sound instead of inventing a persona.
          </Text>
        </View>
      ) : null}

      {tracks.map((track) => (
        <TrackRow
          actionLabel="Claim"
          actionLoading={claimingId === track.id}
          key={track.id}
          onAction={() => onClaim(track.id)}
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
