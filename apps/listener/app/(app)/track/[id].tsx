import { Audio, type AVPlaybackStatus } from 'expo-av';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  makePlaybackEventBody,
  useListenerApi,
  type CatalogTrack,
} from '../../../src/api/listener';
import { AiOriginBadge, BrandHeader, CommissionBadge } from '../../../src/components/listener';
import { usePlayback } from '../../../src/playback/PlaybackContext';
import { tokens } from '../../../src/theme/tokens';

const PLAYBACK_EVENT_THROTTLE_MS = 10_000;

export default function TrackPlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const listenerApi = useListenerApi();
  const { setNowPlaying, setPlaying } = usePlayback();
  const soundRef = useRef<Audio.Sound | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const deviceHashRef = useRef(createPlaybackDeviceHash());
  const lastEventRef = useRef({ progressMs: 0, sentAt: 0 });
  const [track, setTrack] = useState<CatalogTrack | null>(null);
  const [progressMs, setProgressMs] = useState(0);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rating, setRating] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const trackId = Array.isArray(id) ? id[0] : id;

    async function loadTrack() {
      if (!trackId) {
        setError('Track id is missing');
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const [nextTrack, session] = await Promise.all([
          listenerApi.getTrack(trackId),
          listenerApi.createPlaybackSession(trackId),
        ]);

        if (!active) {
          return;
        }

        setTrack(nextTrack);
        sessionIdRef.current = session.sessionId;
        const { sound } = await Audio.Sound.createAsync(
          { uri: session.signedUrl },
          { progressUpdateIntervalMillis: 1000, shouldPlay: true },
          (status) => void onPlaybackStatusUpdate(status, trackId),
        );

        if (!active) {
          await sound.unloadAsync();
          return;
        }

        soundRef.current = sound;
        setNowPlaying(nextTrack, true);
        setError(null);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to start playback');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadTrack();

    return () => {
      active = false;
      sessionIdRef.current = null;
      const sound = soundRef.current;
      soundRef.current = null;
      if (sound) {
        void sound.unloadAsync();
      }
    };
  }, [id, listenerApi, setNowPlaying]);

  async function onPlaybackStatusUpdate(status: AVPlaybackStatus, trackId: string) {
    if (!status.isLoaded) {
      return;
    }

    const nextProgressMs = Math.max(0, status.positionMillis);
    setProgressMs(nextProgressMs);
    setDurationMs(status.durationMillis ?? null);
    setPlaying(status.isPlaying);

    const now = Date.now();
    const elapsed = now - lastEventRef.current.sentAt;
    const moved = Math.abs(nextProgressMs - lastEventRef.current.progressMs) >= 1000;
    const sessionId = sessionIdRef.current;

    if (sessionId && moved && elapsed >= PLAYBACK_EVENT_THROTTLE_MS) {
      lastEventRef.current = { progressMs: nextProgressMs, sentAt: now };
      try {
        await listenerApi.recordPlaybackEvent(
          makePlaybackEventBody(trackId, sessionId, nextProgressMs, deviceHashRef.current),
        );
      } catch {
        // Playback should keep running even if analytics delivery is temporarily unavailable.
      }
    }
  }

  async function toggleSave() {
    if (!track) {
      return;
    }

    await runAction(async () => {
      const result = await listenerApi.toggleSave(track.id);
      setActionMessage(result.saved ? 'Saved to library' : 'Removed from library');
    });
  }

  async function rate(score: number) {
    if (!track) {
      return;
    }

    await runAction(async () => {
      const result = await listenerApi.rateTrack(track.id, score);
      setRating(result.score);
      setActionMessage(`Rated ${result.score}/5`);
    });
  }

  async function shareTrack() {
    if (!track) {
      return;
    }

    await runAction(async () => {
      try {
        await listenerApi.createShare({ trackId: track.id, channel: 'system' });
      } catch {
        // Sharing should stay available if analytics delivery is temporarily unavailable.
      }
      await Share.share({
        message: `Listen to ${track.title} on Wavelength`,
        title: track.title,
      });
    });
  }

  async function followCreator() {
    const creatorId = track?.creator?.id;

    if (!creatorId) {
      return;
    }

    await runAction(async () => {
      const result = await listenerApi.toggleFollow(creatorId);
      setActionMessage(result.following ? 'Following creator' : 'Unfollowed creator');
    });
  }

  async function runAction(action: () => Promise<void>) {
    try {
      setError(null);
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    }
  }

  const progressLabel = formatProgress(progressMs, durationMs);

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.container}>
      <BrandHeader
        copy={track?.creator?.displayName ?? track?.partner?.name ?? 'Wavelength creator'}
        eyebrow="Now playing"
        title={track?.title ?? 'Loading track'}
      />

      {loading ? <ActivityIndicator color={tokens.colors.magenta} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {track ? (
        <>
          <View style={styles.badges}>
            {track.aiOrigin ? <AiOriginBadge /> : null}
            {track.status === 'COMMISSION_ELIGIBLE' || track.status === 'COMMISSIONED' ? (
              <CommissionBadge />
            ) : null}
          </View>

          <View style={styles.player}>
            <Text style={styles.progress}>{progressLabel}</Text>
            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { width: `${getProgressPercent(progressMs, durationMs)}%` }]} />
            </View>
          </View>

          <View style={styles.actions}>
            <ActionButton label="Save" onPress={() => void toggleSave()} />
            <ActionButton label="Share" onPress={() => void shareTrack()} />
            <ActionButton
              disabled={!track.creator?.id}
              label="Follow creator"
              onPress={() => void followCreator()}
            />
          </View>

          <Text style={styles.sectionLabel}>Rate this track</Text>
          <View style={styles.ratingRow}>
            {[1, 2, 3, 4, 5].map((score) => (
              <Pressable
                key={score}
                onPress={() => void rate(score)}
                style={({ pressed }) => [
                  styles.ratingButton,
                  rating === score && styles.ratingButtonSelected,
                  pressed && styles.buttonPressed,
                ]}
              >
                <Text style={[styles.ratingText, rating === score && styles.ratingTextSelected]}>
                  {score}
                </Text>
              </Pressable>
            ))}
          </View>

          {actionMessage ? <Text style={styles.actionMessage}>{actionMessage}</Text> : null}
        </>
      ) : null}
    </ScrollView>
  );
}

function ActionButton({
  disabled,
  label,
  onPress,
}: {
  disabled?: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionButton,
        disabled && styles.buttonDisabled,
        pressed && styles.buttonPressed,
      ]}
    >
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

function formatProgress(progressMs: number, durationMs: number | null) {
  const progress = formatTime(progressMs);
  return durationMs ? `${progress} / ${formatTime(durationMs)}` : progress;
}

function formatTime(ms: number) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function getProgressPercent(progressMs: number, durationMs: number | null) {
  if (!durationMs) {
    return 0;
  }

  return Math.min(100, Math.max(0, (progressMs / durationMs) * 100));
}

function createPlaybackDeviceHash() {
  return `listener-${Math.random().toString(36).slice(2)}`;
}

const styles = StyleSheet.create({
  actionButton: {
    alignItems: 'center',
    backgroundColor: tokens.colors.magenta,
    borderRadius: 14,
    flexGrow: 1,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.md,
  },
  actionMessage: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.body,
    fontSize: 15,
    fontWeight: '800',
  },
  actionText: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.body,
    fontSize: 14,
    fontWeight: '900',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space.sm,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space.sm,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  buttonPressed: {
    transform: [{ scale: 0.98 }],
  },
  container: {
    backgroundColor: tokens.colors.charcoal,
    flex: 1,
  },
  content: {
    gap: tokens.space.md,
    padding: tokens.space.lg,
    paddingBottom: tokens.space.xl,
  },
  error: {
    color: tokens.colors.orange,
    fontFamily: tokens.fonts.body,
    fontSize: 15,
  },
  player: {
    backgroundColor: '#242424',
    borderColor: tokens.colors.purple,
    borderRadius: 22,
    borderWidth: 1,
    gap: tokens.space.md,
    padding: tokens.space.lg,
  },
  progress: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 28,
    fontWeight: '900',
  },
  progressBar: {
    backgroundColor: '#111111',
    borderRadius: 999,
    height: 10,
    overflow: 'hidden',
  },
  progressFill: {
    backgroundColor: tokens.colors.magenta,
    height: '100%',
  },
  ratingButton: {
    alignItems: 'center',
    borderColor: tokens.colors.purple,
    borderRadius: 999,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  ratingButtonSelected: {
    backgroundColor: tokens.colors.yellow,
    borderColor: tokens.colors.yellow,
  },
  ratingRow: {
    flexDirection: 'row',
    gap: tokens.space.sm,
  },
  ratingText: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 16,
    fontWeight: '900',
  },
  ratingTextSelected: {
    color: tokens.colors.charcoal,
  },
  sectionLabel: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
});
