import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import type { CatalogTrack } from '../api/listener';

type PlaybackState = {
  track: CatalogTrack | null;
  isPlaying: boolean;
  setNowPlaying: (track: CatalogTrack | null, isPlaying?: boolean) => void;
  setPlaying: (isPlaying: boolean) => void;
};

const PlaybackContext = createContext<PlaybackState | null>(null);

export function PlaybackProvider({ children }: { children: ReactNode }) {
  const [track, setTrack] = useState<CatalogTrack | null>(null);
  const [isPlaying, setPlaying] = useState(false);
  const setNowPlaying = useCallback((next: CatalogTrack | null, playing = true) => {
    setTrack(next);
    setPlaying(Boolean(next) && playing);
  }, []);

  const value = useMemo(
    () => ({
      track,
      isPlaying,
      setNowPlaying,
      setPlaying,
    }),
    [isPlaying, setNowPlaying, track],
  );

  return <PlaybackContext.Provider value={value}>{children}</PlaybackContext.Provider>;
}

export function usePlayback() {
  const context = useContext(PlaybackContext);

  if (!context) {
    throw new Error('usePlayback requires PlaybackProvider');
  }

  return context;
}
