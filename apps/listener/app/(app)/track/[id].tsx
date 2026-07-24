import { Audio, type AVPlaybackStatus } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  makePlaybackEventBody,
  useListenerApi,
  type CatalogTrack,
} from '../../../src/api/listener';
import { AddToPlaylistSheet } from '../../../src/components/AddToPlaylistSheet';
import { PlatformBadge } from '../../../src/components/PlatformBadge';
import { PlayingArtwork } from '../../../src/components/PlayingArtwork';
import { PressableScale } from '../../../src/components/PressableScale';
import { TrackMoreMenu } from '../../../src/components/TrackMoreMenu';
import { VolumeSlider } from '../../../src/components/VolumeSlider';
import { WaveLogo } from '../../../src/components/WaveLogo';
import { useDemoLibrary } from '../../../src/demo/demoLibrary';
import {
  DEMO_TRACKS,
  castDemoVote,
  getDemoTrack,
  getDemoVotes,
  hasDemoVoted,
  isDemoTrackId,
  type DemoTrack,
} from '../../../src/demo/seedTracks';
import { resolveDemoAudioUri, usePlayback } from '../../../src/playback/PlaybackContext';
import { tokens } from '../../../src/theme/tokens';

const PLAYBACK_EVENT_THROTTLE_MS = 10_000;
const demoFavorites = new Set<string>();

export default function TrackPlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const listenerApi = useListenerApi();
  const {
    track: nowPlaying,
    setNowPlaying,
    setPlaying,
    syncPlayingState,
    attachSound,
    releaseSound,
    getSound,
    isPlaying,
  } = usePlayback();
  const soundRef = useRef<Audio.Sound | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const deviceHashRef = useRef(createPlaybackDeviceHash());
  const lastEventRef = useRef({ progressMs: 0, sentAt: 0 });
  const [track, setTrack] = useState<(CatalogTrack | DemoTrack) | null>(null);
  const [progressMs, setProgressMs] = useState(0);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [barWidth, setBarWidth] = useState(0);
  const [volume, setVolume] = useState(1);
  const [favorited, setFavorited] = useState(false);
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [votes, setVotes] = useState(0);
  const [hasVoted, setHasVoted] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [artBox, setArtBox] = useState(0);
  const library = useDemoLibrary();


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
      setError(null);
      setProgressMs(0);
      setDurationMs(null);
      setFavorited(false);
      setVotes(0);
      setHasVoted(false);
      setLyricsOpen(false);
      setMoreOpen(false);
      setVolume(1);

      try {
        if (isDemoTrackId(trackId)) {
          const demo = getDemoTrack(trackId);
          if (!demo) {
            throw new Error('Demo track not found');
          }
          if (!active) {
            return;
          }

          setTrack(demo);
          sessionIdRef.current = null;
          setFavorited(demoFavorites.has(demo.id));
          setVotes(getDemoVotes(demo.id));
          setHasVoted(hasDemoVoted(demo.id));

          // Reuse sound started from album / mini player — don't restart the song.
          const existing = getSound();
          if (existing && nowPlaying?.id === trackId) {
            soundRef.current = existing;
            existing.setOnPlaybackStatusUpdate((status) => {
              void onPlaybackStatusUpdate(status, trackId);
            });
            try {
              const status = await existing.getStatusAsync();
              if (status.isLoaded && active) {
                setProgressMs(status.positionMillis);
                setDurationMs(status.durationMillis ?? null);
                syncPlayingState(status.isPlaying);
              }
            } catch {
              // ignore
            }
            setError(null);
            return;
          }

          await releaseSound();

          const uri = await resolveDemoAudioUri(demo.audio);
          if (!active) {
            return;
          }

          const { sound } = await Audio.Sound.createAsync(
            { uri },
            { progressUpdateIntervalMillis: 500, shouldPlay: true, volume: 1.0 },
            (status) => {
              void onPlaybackStatusUpdate(status, trackId);
            },
          );

          if (!active) {
            await sound.unloadAsync();
            return;
          }

          soundRef.current = sound;
          attachSound(sound);
          setNowPlaying(demo, true);
          setError(null);
          return;
        }

        await releaseSound();

        const [nextTrack, session] = await Promise.all([
          listenerApi.getTrack(trackId),
          listenerApi.createPlaybackSession(trackId),
        ]);

        if (!active) {
          return;
        }

        setTrack(nextTrack);
        sessionIdRef.current = session.sessionId;
        setVotes(nextTrack.voteCount ?? 0);
        try {
          const saves = await listenerApi.listSaves();
          if (active) {
            setFavorited(saves.some((save) => save.trackId === trackId));
          }
        } catch {
          // favorite state optional if network fails
        }
        try {
          const voteStatus = await listenerApi.getTrackVotes(trackId);
          if (active) {
            setVotes(voteStatus.voteCount);
            setHasVoted(voteStatus.hasVoted);
          }
        } catch {
          // vote state optional if network fails
        }
        const { sound } = await Audio.Sound.createAsync(
          { uri: session.signedUrl },
          { progressUpdateIntervalMillis: 500, shouldPlay: true, volume: 1.0 },
          (status) => {
            void onPlaybackStatusUpdate(status, trackId);
          },
        );

        if (!active) {
          await sound.unloadAsync();
          return;
        }

        soundRef.current = sound;
        attachSound(sound);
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
      // Keep global sound alive when leaving full player (mini player continues).
      soundRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function onPlaybackStatusUpdate(status: AVPlaybackStatus, trackId: string) {
    if (!status.isLoaded) {
      if (status.error) {
        setError(status.error);
      }
      return;
    }

    const nextProgressMs = Math.max(0, status.positionMillis);
    setProgressMs(nextProgressMs);
    setDurationMs(status.durationMillis ?? null);
    syncPlayingState(status.isPlaying);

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
        // keep playback even if analytics fails
      }
    }
  }

  async function seekTo(event: GestureResponderEvent) {
    if (!durationMs || !barWidth || !soundRef.current) {
      return;
    }
    const ratio = Math.min(1, Math.max(0, event.nativeEvent.locationX / barWidth));
    const position = Math.floor(durationMs * ratio);
    try {
      await soundRef.current.setPositionAsync(position);
      setProgressMs(position);
    } catch {
      // ignore
    }
  }

  function goRelative(delta: number) {
    const trackId = Array.isArray(id) ? id[0] : id;
    if (!trackId || !isDemoTrackId(trackId)) {
      return;
    }
    const index = DEMO_TRACKS.findIndex((item) => item.id === trackId);
    if (index < 0) {
      return;
    }
    let nextIndex = index + delta;
    if (shuffle) {
      nextIndex = Math.floor(Math.random() * DEMO_TRACKS.length);
    } else {
      nextIndex = (index + delta + DEMO_TRACKS.length) % DEMO_TRACKS.length;
    }
    router.replace({ pathname: '/track/[id]', params: { id: DEMO_TRACKS[nextIndex].id } });
  }

  async function toggleFavorite() {
    if (!track || favoriteBusy) {
      return;
    }

    setFavoriteBusy(true);
    try {
      if (isDemoTrackId(track.id)) {
        const next = !favorited;
        if (next) {
          demoFavorites.add(track.id);
        } else {
          demoFavorites.delete(track.id);
        }
        setFavorited(next);
        return;
      }

      const result = await listenerApi.toggleSave(track.id);
      setFavorited(result.saved);
    } catch {
      // keep silent — star state is the feedback
    } finally {
      setFavoriteBusy(false);
    }
  }

  async function castVote() {
    if (!track || hasVoted) {
      return;
    }
    if (isDemoTrackId(track.id)) {
      const next = castDemoVote(track.id);
      if (next == null) {
        setHasVoted(true);
        return;
      }
      setVotes(next);
      setHasVoted(true);
      return;
    }

    setHasVoted(true);
    setVotes((current) => current + 1);
    try {
      const result = await listenerApi.castTrackVote(track.id);
      setVotes(result.voteCount);
      setHasVoted(result.hasVoted);
    } catch {
      // Already voted or offline — keep optimistic state; a later refresh will reconcile.
    }
  }

  const artist = track?.creator?.displayName ?? track?.partner?.name ?? 'Wave';
  const demoArt =
    track && isDemoTrackId(track.id) ? getDemoTrack(track.id)?.artwork : undefined;
  const artwork =
    demoArt ??
    (track && 'artwork' in track ? (track as DemoTrack).artwork : undefined) ??
    (track?.artworkUrl ? { uri: track.artworkUrl } : undefined);
  const remainingMs = durationMs ? Math.max(0, durationMs - progressMs) : null;
  const lyrics =
    track && 'lyrics' in track ? (track.lyrics as string | null | undefined) : undefined;
  const hasLyrics = Boolean(lyrics && lyrics.trim().length > 0);

  return (
    <View style={[styles.container, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.topBar}>
        <PressableScale accessibilityLabel="Close player" hitSlop={12} onPress={() => router.back()}>
          <Ionicons color={tokens.colors.foreground} name="chevron-down" size={28} />
        </PressableScale>
        <WaveLogo height={26} style={styles.topLogo} />
        <PressableScale
          accessibilityLabel="More options"
          hitSlop={12}
          onPress={() => setMoreOpen(true)}
        >
          <Ionicons color={tokens.colors.foreground} name="ellipsis-horizontal" size={22} />
        </PressableScale>
      </View>

      {loading ? <ActivityIndicator color={tokens.colors.primary} style={styles.loader} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {track ? (
        <>
          <View
            onLayout={(event: LayoutChangeEvent) => {
              const { width, height } = event.nativeEvent.layout;
              // Fit the full square inside the slot — never clip into the artwork.
              setArtBox(Math.max(0, Math.floor(Math.min(width, height) * 0.92)));
            }}
            style={styles.artWrap}
          >
            <PlayingArtwork
              fallback={<Ionicons color={tokens.colors.primary} name="musical-notes" size={48} />}
              isPlaying={isPlaying}
              size={artBox || undefined}
              source={artwork}
              trackId={track.id}
            />
          </View>

          <View style={styles.info}>
            <View style={styles.titleRow}>
              <Text numberOfLines={1} style={styles.title}>
                {track.title}
              </Text>
              <PressableScale
                accessibilityLabel={favorited ? 'Remove from favourites' : 'Add to favourites'}
                disabled={favoriteBusy}
                onPress={() => void toggleFavorite()}
                scaleTo={0.82}
                style={[styles.favCircle, favorited && styles.favCircleActive]}
              >
                <Ionicons
                  color={favorited ? tokens.colors.primaryForeground : tokens.colors.primary}
                  name={favorited ? 'star' : 'star-outline'}
                  size={18}
                />
              </PressableScale>
            </View>
            <Text style={styles.artist}>{artist}</Text>
          </View>

          <View style={styles.scrub}>
            <PressableScale
              onLayout={(event: LayoutChangeEvent) => setBarWidth(event.nativeEvent.layout.width)}
              onPress={seekTo}
              scaleTo={0.99}
              style={styles.scrubTrack}
            >
              <View style={[styles.scrubFill, { width: `${getProgressPercent(progressMs, durationMs)}%` }]} />
              <View
                style={[
                  styles.scrubThumb,
                  { left: `${Math.max(0, getProgressPercent(progressMs, durationMs) - 1)}%` },
                ]}
              />
            </PressableScale>
            <View style={styles.times}>
              <Text style={styles.time}>{formatTime(progressMs)}</Text>
              <Text style={styles.time}>
                {remainingMs != null ? `-${formatTime(remainingMs)}` : '--:--'}
              </Text>
            </View>
          </View>

          <View style={styles.controls}>
            <PressableScale hitSlop={8} onPress={() => setShuffle((value) => !value)}>
              <Ionicons
                color={shuffle ? tokens.colors.primary : tokens.colors.muted}
                name="shuffle"
                size={22}
              />
            </PressableScale>
            <PressableScale hitSlop={8} onPress={() => goRelative(-1)}>
              <Ionicons color={tokens.colors.foreground} name="play-skip-back" size={28} />
            </PressableScale>
            <PressableScale
              accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
              onPress={() => setPlaying(!isPlaying)}
              scaleTo={0.88}
              style={styles.playCircle}
            >
              <Ionicons
                color={tokens.colors.background}
                name={isPlaying ? 'pause' : 'play'}
                size={32}
                style={isPlaying ? undefined : styles.playOffset}
              />
            </PressableScale>
            <PressableScale hitSlop={8} onPress={() => goRelative(1)}>
              <Ionicons color={tokens.colors.foreground} name="play-skip-forward" size={28} />
            </PressableScale>
            <PressableScale hitSlop={8} onPress={() => setRepeat((value) => !value)}>
              <Ionicons
                color={repeat ? tokens.colors.primary : tokens.colors.muted}
                name="repeat"
                size={22}
              />
            </PressableScale>
          </View>

          <View style={styles.metaPanel}>
            <PlatformBadge
              name={track.generationPlatform?.name}
              slug={track.generationPlatform?.slug}
            />

            <View style={styles.actionRow}>
              <PressableScale
                accessibilityLabel={hasLyrics ? 'Show lyrics' : 'No lyrics available'}
                disabled={!hasLyrics}
                onPress={() => hasLyrics && setLyricsOpen(true)}
                style={[styles.actionBtn, !hasLyrics && styles.actionBtnMuted]}
              >
                <Ionicons
                  color={hasLyrics ? tokens.colors.primary : tokens.colors.muted}
                  name="document-text"
                  size={20}
                />
                <Text style={[styles.actionBtnText, !hasLyrics && styles.actionBtnTextMuted]}>
                  Lyrics
                </Text>
              </PressableScale>

              <PressableScale
                accessibilityLabel={hasVoted ? 'Already voted' : 'Vote to commission'}
                disabled={hasVoted}
                onPress={() => void castVote()}
                style={[styles.actionBtn, hasVoted && styles.actionBtnVoted]}
              >
                <Ionicons
                  color={hasVoted ? tokens.colors.primary : tokens.colors.muted}
                  name="thumbs-up"
                  size={20}
                />
                <Text style={[styles.actionBtnText, hasVoted && styles.actionBtnTextVoted]}>
                  {hasVoted ? `Voted · ${votes}` : `Vote · ${votes}`}
                </Text>
              </PressableScale>
            </View>
            <Text style={styles.voteHint}>More votes raise the chance this track gets commissioned.</Text>
          </View>

          <View style={styles.volumeRow}>
            <Ionicons color={tokens.colors.muted} name="volume-low" size={18} />
            <VolumeSlider
              onChange={(next) => {
                void soundRef.current?.setVolumeAsync(next).catch(() => undefined);
              }}
              onChangeEnd={setVolume}
              value={volume}
            />
            <Ionicons color={tokens.colors.muted} name="volume-high" size={18} />
          </View>
        </>
      ) : null}

      <Modal animationType="slide" onRequestClose={() => setLyricsOpen(false)} transparent visible={lyricsOpen}>
        <View style={styles.lyricsSheet}>
          <View style={styles.lyricsCard}>
            <View style={styles.lyricsHead}>
              <Text style={styles.lyricsTitle}>Lyrics</Text>
              <PressableScale onPress={() => setLyricsOpen(false)}>
                <Ionicons color={tokens.colors.foreground} name="close" size={24} />
              </PressableScale>
            </View>
            <ScrollView>
              <Text style={styles.lyricsBody}>{lyrics}</Text>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {track ? (
        <TrackMoreMenu
          artistName={artist}
          favoriteBusy={favoriteBusy}
          favorited={favorited}
          hasLyrics={hasLyrics}
          inLibrary={
            track
              ? isDemoTrackId(track.id)
                ? library.has(track.id)
                : favorited
              : false
          }
          onAddToLibrary={() => {
            void (async () => {
              if (!track) {
                return;
              }
              if (isDemoTrackId(track.id)) {
                library.add(track.id);
                return;
              }
              if (favorited || favoriteBusy) {
                return;
              }
              setFavoriteBusy(true);
              try {
                const result = await listenerApi.toggleSave(track.id);
                setFavorited(result.saved);
              } catch {
                // keep silent — button state is the feedback
              } finally {
                setFavoriteBusy(false);
              }
            })();
          }}
          onAddToPlaylist={() => {
            setMoreOpen(false);
            setPlaylistOpen(true);
          }}
          onClose={() => setMoreOpen(false)}
          onShareLyrics={() => {
            setMoreOpen(false);
            setLyricsOpen(true);
          }}
          onToggleFavorite={() => void toggleFavorite()}
          trackTitle={track.title}
          visible={moreOpen}
        />
      ) : null}

      {track ? (
        <AddToPlaylistSheet
          onClose={() => setPlaylistOpen(false)}
          trackId={track.id}
          trackTitle={track.title}
          visible={playlistOpen}
        />
      ) : null}
    </View>
  );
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
  actionBtn: {
    alignItems: 'center',
    backgroundColor: tokens.colors.card,
    borderColor: tokens.colors.border,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  actionBtnMuted: {
    opacity: 0.7,
  },
  actionBtnText: {
    color: tokens.colors.foreground,
    fontFamily: tokens.fonts.bodyBold,
    fontSize: 13,
  },
  actionBtnTextMuted: {
    color: tokens.colors.muted,
  },
  actionBtnTextVoted: {
    color: tokens.colors.primary,
  },
  actionBtnVoted: {
    borderColor: tokens.colors.primary,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space.sm,
  },
  artWrap: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    minHeight: 0,
    // visible so a fitted square is never mid-cropped by this wrapper
    overflow: 'visible',
    zIndex: 0,
  },
  artist: {
    color: tokens.colors.muted,
    fontFamily: tokens.fonts.body,
    fontSize: 15,
    marginTop: 4,
  },
  container: {
    backgroundColor: tokens.colors.background,
    flex: 1,
    paddingHorizontal: tokens.space.lg,
  },
  controls: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: tokens.space.md,
    paddingHorizontal: tokens.space.sm,
  },
  error: {
    color: tokens.colors.destructive,
    fontFamily: tokens.fonts.body,
    fontSize: 14,
    textAlign: 'center',
  },
  favCircle: {
    alignItems: 'center',
    borderColor: tokens.colors.primary,
    borderRadius: 999,
    borderWidth: 1.5,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  favCircleActive: {
    backgroundColor: tokens.colors.primary,
    borderColor: tokens.colors.primary,
  },
  info: {
    marginBottom: tokens.space.md,
  },
  loader: {
    marginVertical: tokens.space.md,
  },
  lyricsBody: {
    color: tokens.colors.foreground,
    fontFamily: tokens.fonts.body,
    fontSize: 16,
    lineHeight: 28,
  },
  lyricsCard: {
    backgroundColor: tokens.colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '70%',
    padding: tokens.space.lg,
  },
  lyricsHead: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: tokens.space.md,
  },
  lyricsSheet: {
    backgroundColor: 'rgba(0,0,0,0.55)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  lyricsTitle: {
    color: tokens.colors.foreground,
    fontFamily: tokens.fonts.display,
    fontSize: 22,
  },
  metaPanel: {
    borderTopColor: tokens.colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: tokens.space.sm,
    marginBottom: tokens.space.md,
    paddingTop: tokens.space.md,
  },
  playCircle: {
    alignItems: 'center',
    backgroundColor: tokens.colors.foreground,
    borderRadius: 999,
    height: 72,
    justifyContent: 'center',
    width: 72,
  },
  playOffset: {
    marginLeft: 3,
  },
  scrub: {
    marginBottom: tokens.space.lg,
  },
  scrubFill: {
    backgroundColor: tokens.colors.foreground,
    borderRadius: 999,
    height: '100%',
  },
  scrubThumb: {
    backgroundColor: tokens.colors.foreground,
    borderRadius: 999,
    height: 12,
    marginTop: -8,
    position: 'absolute',
    top: '50%',
    width: 12,
  },
  scrubTrack: {
    backgroundColor: tokens.colors.border,
    borderRadius: 999,
    height: 4,
    justifyContent: 'center',
    marginBottom: tokens.space.sm,
  },
  time: {
    color: tokens.colors.muted,
    fontFamily: tokens.fonts.body,
    fontSize: 12,
  },
  times: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  title: {
    color: tokens.colors.foreground,
    flexShrink: 1,
    fontFamily: tokens.fonts.display,
    fontSize: 26,
    letterSpacing: -0.5,
  },
  titleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  topBar: {
    alignItems: 'center',
    backgroundColor: tokens.colors.background,
    elevation: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: tokens.space.sm,
    paddingBottom: 4,
    position: 'relative',
    zIndex: 10,
  },
  topLogo: {
    alignSelf: 'center',
  },
  volumeRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: tokens.space.sm,
  },
  voteHint: {
    color: tokens.colors.muted,
    fontFamily: tokens.fonts.body,
    fontSize: 12,
    lineHeight: 16,
  },
});
