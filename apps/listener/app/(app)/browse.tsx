import { StyleSheet, Text, View } from 'react-native';

import { tokens } from '../../src/theme/tokens';

export default function BrowseScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.kicker}>Browse</Text>
      <Text style={styles.title}>Track discovery starts here.</Text>
      <Text style={styles.copy}>Category chips, search, and public catalog results land in a later task.</Text>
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
