import { StyleSheet, Text, View } from 'react-native';

import { tokens } from '../../src/theme/tokens';

export default function LibraryScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.kicker}>Library</Text>
      <Text style={styles.title}>Saved tracks will appear here.</Text>
      <Text style={styles.copy}>Listener saves are intentionally deferred until the API tasks.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: tokens.colors.charcoal,
    flex: 1,
    gap: tokens.space.md,
    justifyContent: 'center',
    padding: tokens.space.lg,
  },
  copy: {
    color: tokens.colors.beige,
    fontSize: 16,
    lineHeight: 24,
  },
  kicker: {
    color: tokens.colors.yellow,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  title: {
    color: tokens.colors.white,
    fontSize: 34,
    fontWeight: '900',
  },
});
