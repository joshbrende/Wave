import { StyleSheet, Text, View } from 'react-native';

import { tokens } from '../theme/tokens';

type BrandHeaderProps = {
  title: string;
  subtitle?: string;
};

export function BrandHeader({ title, subtitle }: BrandHeaderProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.kicker}>Wavelength Creator</Text>
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: tokens.space.sm,
  },
  kicker: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.body,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.8,
    textTransform: 'uppercase',
  },
  subtitle: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 16,
    lineHeight: 24,
  },
  title: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 40,
    fontWeight: '900',
    letterSpacing: -1,
  },
});
