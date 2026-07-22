import { act, create } from 'react-test-renderer';
import { useEffect } from 'react';

import { PlaybackProvider, usePlayback } from '../src/playback/PlaybackContext';
import type { CatalogTrack } from '../src/api/listener';

const track: CatalogTrack = {
  aiOrigin: true,
  creator: null,
  generationPlatform: { name: 'Suno', slug: 'suno' },
  id: 'track-1',
  outputClass: 'FULL_SONG',
  partner: null,
  status: 'PUBLISHED',
  title: 'Neon Rain',
};

describe('PlaybackProvider', () => {
  test('shares the selected now-playing track and its playing state', () => {
    let playback!: ReturnType<typeof usePlayback>;

    function Consumer() {
      const context = usePlayback();

      useEffect(() => {
        playback = context;
      }, [context]);

      return null;
    }

    act(() => {
      create(
        <PlaybackProvider>
          <Consumer />
        </PlaybackProvider>,
      );
    });

    expect(playback.track).toBeNull();
    expect(playback.isPlaying).toBe(false);

    act(() => {
      playback.setNowPlaying(track);
    });

    expect(playback.track).toEqual(track);
    expect(playback.isPlaying).toBe(true);

    act(() => {
      playback.setPlaying(false);
    });

    expect(playback.isPlaying).toBe(false);
  });
});
