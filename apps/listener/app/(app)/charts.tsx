import { StyleSheet, Text, View } from 'react-native';

import { tokens } from '../../src/theme/tokens';

export default function ChartsScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.kicker}>Charts</Text>
      <Text style={styles.title}>Global rankings are warming up.</Text>
      <Text style={styles.copy}>Chart lists will use the existing chart API in a later task.</Text>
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
