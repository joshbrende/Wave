import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { usePlayback } from '../playback/PlaybackContext';
import { tokens } from '../theme/tokens';

export function MiniPlayer() {
  const { track, isPlaying, setPlaying } = usePlayback();

  if (!track) {
    return null;
  }

  return (
    <View style={styles.bar}>
      <Link asChild href={`/track/${track.id}`}>
        <Pressable style={styles.titleHit}>
          <Text numberOfLines={1} style={styles.title}>
            {track.title}
          </Text>
        </Pressable>
      </Link>
      <Pressable
        accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
        onPress={() => setPlaying(!isPlaying)}
        style={({ pressed }) => [styles.controlHit, pressed && styles.controlPressed]}
      >
        <Text style={styles.control}>{isPlaying ? 'Pause' : 'Play'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    alignItems: 'center',
    backgroundColor: tokens.colors.charcoal,
    borderColor: tokens.colors.purple,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: tokens.space.sm,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.sm,
  },
  control: {
    color: tokens.colors.magenta,
    fontFamily: tokens.fonts.body,
    fontWeight: '800',
  },
  controlHit: {
    padding: tokens.space.xs,
  },
  controlPressed: {
    opacity: 0.7,
  },
  title: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.body,
    fontWeight: '700',
  },
  titleHit: {
    flex: 1,
  },
});
