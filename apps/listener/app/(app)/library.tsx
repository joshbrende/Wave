import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  useListenerApi,
  type CatalogTrack,
  type ListenerFollow,
} from '../../src/api/listener';
import { BrandHeader, TrackCard } from '../../src/components/listener';
import { tokens } from '../../src/theme/tokens';

export default function LibraryScreen() {
  const listenerApi = useListenerApi();
  const [tracks, setTracks] = useState<CatalogTrack[]>([]);
  const [follows, setFollows] = useState<ListenerFollow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyFollowId, setBusyFollowId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);

    Promise.all([listenerApi.listSaves(), listenerApi.listFollows()])
      .then(([saves, nextFollows]) => {
        if (!active) return;

        setTracks(
          saves
            .map((save) => save.track)
            .filter((track): track is CatalogTrack => Boolean(track)),
        );
        setFollows(nextFollows);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load library');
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

  async function unfollow(creatorProfileId: string) {
    setBusyFollowId(creatorProfileId);
    try {
      const result = await listenerApi.toggleFollow(creatorProfileId);
      if (!result.following) {
        setFollows((current) =>
          current.filter((follow) => follow.creatorProfileId !== creatorProfileId),
        );
      }
    } catch {
      /* keep list */
    } finally {
      setBusyFollowId(null);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.container}>
      <BrandHeader
        copy="Saves and follows stay on your Wave account across web and mobile."
        eyebrow="Library"
        title="Your collection"
      />

      {loading ? <ActivityIndicator color={tokens.colors.magenta} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.section}>Saved tracks</Text>
      {!loading && !error && tracks.length === 0 ? (
        <Text style={styles.empty}>Save tracks from the player to build your library.</Text>
      ) : null}
      {tracks.map((track) => (
        <TrackCard cta="Replay saved track" key={track.id} track={track} />
      ))}

      <Text style={styles.section}>Following</Text>
      {!loading && follows.length === 0 ? (
        <Text style={styles.empty}>Follow creators from a track page.</Text>
      ) : null}
      {follows.map((follow) => (
        <View key={follow.id} style={styles.followCard}>
          <View style={styles.followCopy}>
            <Text style={styles.followName}>
              {follow.creator?.displayName ?? 'Creator'}
            </Text>
            <Text style={styles.empty}>
              {follow.creator?.verified ? 'Verified · ' : ''}
              {follow.creator?.bio ?? 'Wave creator'}
            </Text>
          </View>
          <Pressable
            disabled={busyFollowId === follow.creatorProfileId}
            onPress={() => void unfollow(follow.creatorProfileId)}
            style={({ pressed }) => [styles.unfollow, pressed && styles.unfollowPressed]}
          >
            <Text style={styles.unfollowText}>
              {busyFollowId === follow.creatorProfileId ? '…' : 'Unfollow'}
            </Text>
          </Pressable>
        </View>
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
  followCard: {
    alignItems: 'center',
    backgroundColor: '#242424',
    borderColor: tokens.colors.purple,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    gap: tokens.space.md,
    padding: tokens.space.md,
  },
  followCopy: {
    flex: 1,
    gap: 4,
  },
  followName: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 18,
    fontWeight: '700',
  },
  section: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 20,
    fontWeight: '700',
    marginTop: tokens.space.sm,
  },
  unfollow: {
    borderColor: tokens.colors.beige,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  unfollowPressed: {
    opacity: 0.7,
  },
  unfollowText: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 13,
  },
});
