'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { CatalogTrack } from '@/src/lib/api';
import { getDemoAudioUrl, resolvePlayableUrl } from '@/src/lib/playback';

const BAND_COUNT = 8;
const IDLE_LEVELS = Array.from({ length: BAND_COUNT }, () => 0.12);

type PlayerContextValue = {
  current: CatalogTrack | null;
  queue: CatalogTrack[];
  playing: boolean;
  progress: number;
  source: 'api' | 'demo' | null;
  error: string | null;
  levels: number[];
  playTrack: (track: CatalogTrack, queue?: CatalogTrack[]) => Promise<void>;
  playNext: () => void;
  playPrev: () => void;
  toggle: () => void;
};

const PlayerContext = createContext<PlayerContextValue | null>(null);

function sampleBands(analyser: AnalyserNode, data: Uint8Array): number[] {
  analyser.getByteFrequencyData(data as Uint8Array<ArrayBuffer>);
  const bands: number[] = [];
  const slice = Math.max(1, Math.floor(data.length / BAND_COUNT));
  for (let i = 0; i < BAND_COUNT; i += 1) {
    let sum = 0;
    const start = i * slice;
    const end = Math.min(data.length, start + slice);
    for (let j = start; j < end; j += 1) sum += data[j] ?? 0;
    const avg = sum / (end - start || 1) / 255;
    bands.push(Math.max(0.08, Math.min(1, avg * 1.35)));
  }
  return bands;
}

function fauxBands(t: number): number[] {
  return Array.from({ length: BAND_COUNT }, (_, i) => {
    const wave = Math.sin(t * 4 + i * 0.7) * 0.5 + 0.5;
    return 0.18 + wave * 0.65;
  });
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const trackRef = useRef<CatalogTrack | null>(null);
  const queueRef = useRef<CatalogTrack[]>([]);
  const indexRef = useRef(0);
  const lastEventAtRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const freqDataRef = useRef<Uint8Array | null>(null);
  const graphReadyRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const playingRef = useRef(false);
  const playTrackRef = useRef<(track: CatalogTrack, queue?: CatalogTrack[]) => Promise<void>>(
    async () => undefined,
  );

  const [current, setCurrent] = useState<CatalogTrack | null>(null);
  const [queue, setQueue] = useState<CatalogTrack[]>([]);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [source, setSource] = useState<'api' | 'demo' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [levels, setLevels] = useState<number[]>(IDLE_LEVELS);

  const ensureAnalyser = useCallback(async (audio: HTMLAudioElement) => {
    if (graphReadyRef.current && analyserRef.current) {
      if (audioCtxRef.current?.state === 'suspended') {
        await audioCtxRef.current.resume();
      }
      return analyserRef.current;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const sourceNode = ctx.createMediaElementSource(audio);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 64;
    analyser.smoothingTimeConstant = 0.75;
    sourceNode.connect(analyser);
    analyser.connect(ctx.destination);

    audioCtxRef.current = ctx;
    analyserRef.current = analyser;
    freqDataRef.current = new Uint8Array(analyser.frequencyBinCount);
    graphReadyRef.current = true;

    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    return analyser;
  }, []);

  const stopVisualizer = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setLevels(IDLE_LEVELS);
  }, []);

  const startVisualizer = useCallback(() => {
    if (rafRef.current != null) return;
    const started = performance.now();

    const tick = (now: number) => {
      if (!playingRef.current) {
        rafRef.current = null;
        setLevels(IDLE_LEVELS);
        return;
      }

      const analyser = analyserRef.current;
      const data = freqDataRef.current;
      if (analyser && data) {
        const next = sampleBands(analyser, data);
        const energy = next.reduce((a, b) => a + b, 0) / next.length;
        setLevels(energy < 0.15 ? fauxBands((now - started) / 1000) : next);
      } else {
        setLevels(fauxBands((now - started) / 1000));
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const playTrack = useCallback(
    async (track: CatalogTrack, nextQueue?: CatalogTrack[]) => {
      const audio = audioRef.current;
      if (!audio) return;

      const resolvedQueue =
        nextQueue && nextQueue.length > 0
          ? nextQueue
          : queueRef.current.some((item) => item.id === track.id)
            ? queueRef.current
            : [track];
      const index = Math.max(
        0,
        resolvedQueue.findIndex((item) => item.id === track.id),
      );

      queueRef.current = resolvedQueue;
      indexRef.current = index;
      setQueue(resolvedQueue);

      trackRef.current = track;
      setCurrent(track);
      setError(null);
      setProgress(0);
      sessionIdRef.current = null;
      lastEventAtRef.current = 0;
      setSource('demo');

      const demoUrl = new URL(getDemoAudioUrl(), window.location.origin).toString();
      if (audio.src !== demoUrl) {
        audio.src = demoUrl;
      }

      // CRITICAL: play() must run in the same turn as the click — no await fetch first.
      try {
        await audio.play();
        playingRef.current = true;
        setPlaying(true);
        startVisualizer();
      } catch {
        setError('Click play once more to unlock audio');
        return;
      }

      try {
        await ensureAnalyser(audio);
      } catch {
        /* faux EQ */
      }

      void (async () => {
        try {
          const res = await fetch('/api/playback/sessions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ trackId: track.id }),
          });
          if (!res.ok) return;

          const session = (await res.json()) as {
            sessionId: string;
            signedUrl: string;
          };
          sessionIdRef.current = session.sessionId;
          const resolved = resolvePlayableUrl(session.signedUrl);
          setSource(resolved.source === 'api' ? 'api' : 'demo');
        } catch {
          /* ignore */
        }
      })();
    },
    [ensureAnalyser, startVisualizer],
  );

  playTrackRef.current = playTrack;

  const playNext = useCallback(() => {
    const q = queueRef.current;
    if (q.length < 2) return;
    const nextIndex = (indexRef.current + 1) % q.length;
    const next = q[nextIndex];
    if (next) void playTrackRef.current(next, q);
  }, []);

  const playPrev = useCallback(() => {
    const audio = audioRef.current;
    const q = queueRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setProgress(0);
      return;
    }
    if (q.length < 2) return;
    const prevIndex = (indexRef.current - 1 + q.length) % q.length;
    const prev = q[prevIndex];
    if (prev) void playTrackRef.current(prev, q);
  }, []);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.src = new URL(getDemoAudioUrl(), window.location.origin).toString();
    audioRef.current = audio;

    const onTimeUpdate = () => {
      if (!audio.duration || Number.isNaN(audio.duration)) {
        setProgress(0);
        return;
      }
      setProgress(audio.currentTime / audio.duration);

      const sessionId = sessionIdRef.current;
      const track = trackRef.current;
      if (!sessionId || !track) return;

      const now = Date.now();
      if (now - lastEventAtRef.current < 15_000) return;
      lastEventAtRef.current = now;

      void fetch('/api/playback/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trackId: track.id,
          sessionId,
          progressMs: Math.round(audio.currentTime * 1000),
        }),
      }).catch(() => {
        /* ignore telemetry failures */
      });
    };

    const onPlay = () => {
      playingRef.current = true;
      setPlaying(true);
      startVisualizer();
    };
    const onPause = () => {
      playingRef.current = false;
      setPlaying(false);
      stopVisualizer();
    };
    const onEnded = () => {
      playingRef.current = false;
      setPlaying(false);
      setProgress(1);
      stopVisualizer();
      const q = queueRef.current;
      if (q.length > 1) {
        const nextIndex = (indexRef.current + 1) % q.length;
        const next = q[nextIndex];
        if (next) void playTrackRef.current(next, q);
      }
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);

    return () => {
      stopVisualizer();
      audio.pause();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      void audioCtxRef.current?.close();
      audioCtxRef.current = null;
      analyserRef.current = null;
      freqDataRef.current = null;
      graphReadyRef.current = false;
      audioRef.current = null;
    };
  }, [startVisualizer, stopVisualizer]);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !trackRef.current) return;

    if (audio.paused) {
      void audio
        .play()
        .then(() => {
          playingRef.current = true;
          setPlaying(true);
          startVisualizer();
          setError(null);
        })
        .catch(() => {
          setError('Click play once more to unlock audio');
        });
    } else {
      audio.pause();
      playingRef.current = false;
      setPlaying(false);
      stopVisualizer();
    }
  }, [startVisualizer, stopVisualizer]);

  const value = useMemo(
    () => ({
      current,
      queue,
      playing,
      progress,
      source,
      error,
      levels,
      playTrack,
      playNext,
      playPrev,
      toggle,
    }),
    [
      current,
      queue,
      playing,
      progress,
      source,
      error,
      levels,
      playTrack,
      playNext,
      playPrev,
      toggle,
    ],
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) {
    throw new Error('usePlayer must be used within PlayerProvider');
  }
  return ctx;
}
