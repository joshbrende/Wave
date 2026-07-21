'use client';

import { Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePlayer } from '@/src/components/PlayerProvider';
import type { CatalogTrack } from '@/src/lib/api';

export function PublicTrackPlayer({ track }: { track: CatalogTrack }) {
  const { playTrack } = usePlayer();

  return (
    <Button size="lg" onClick={() => void playTrack(track, [track])}>
      <Play className="size-5 fill-current" />
      Play track
    </Button>
  );
}
