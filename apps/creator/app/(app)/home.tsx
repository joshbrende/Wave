import { StyleSheet, Text, View } from 'react-native';

import { BrandHeader } from '../../src/components/BrandHeader';
import { tokens } from '../../src/theme/tokens';

export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <BrandHeader
        title="Wavelength"
        subtitle="Your creator control room for claims, releases, and signal from the catalog."
      />
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Start with Claims</Text>
        <Text style={styles.cardCopy}>
          Find unclaimed tracks, attach your creator identity, and prep your next release.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#242424',
    borderColor: tokens.colors.magenta,
    borderRadius: 20,
    borderWidth: 1,
    gap: tokens.space.sm,
    padding: tokens.space.lg,
  },
  cardCopy: {
    color: tokens.colors.beige,
    fontSize: 16,
    lineHeight: 24,
  },
  cardTitle: {
    color: tokens.colors.white,
    fontSize: 22,
    fontWeight: '800',
  },
  container: {
    backgroundColor: tokens.colors.charcoal,
    flex: 1,
    gap: tokens.space.xl,
    padding: tokens.space.lg,
    paddingTop: tokens.space.xl,
  },
});
