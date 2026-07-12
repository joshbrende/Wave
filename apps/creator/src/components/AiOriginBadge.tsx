import { StyleSheet, Text, View } from 'react-native';

import { tokens } from '../theme/tokens';

type AiOriginBadgeProps = {
  aiOrigin: boolean;
};

export function AiOriginBadge({ aiOrigin }: AiOriginBadgeProps) {
  return (
    <View style={[styles.badge, aiOrigin ? styles.ai : styles.human]}>
      <Text style={styles.text}>{aiOrigin ? 'AI-origin' : 'Creator-origin'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ai: {
    borderColor: tokens.colors.yellow,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: tokens.space.sm,
    paddingVertical: tokens.space.xs,
  },
  human: {
    borderColor: tokens.colors.beige,
  },
  text: {
    color: tokens.colors.beige,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
});
