import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tokens } from '../../src/theme/tokens';

export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        <Text style={styles.kicker}>Wavelength Listener</Text>
        <Text style={styles.brand}>Wavelength</Text>
        <Text style={styles.copy}>Find AI tracks, charts, and creator signals in one place.</Text>
        <Link asChild href="/(app)/browse">
          <Pressable style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}>
            <Text style={styles.ctaText}>Browse tracks</Text>
          </Pressable>
        </Link>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 58,
    fontWeight: '900',
    letterSpacing: -2,
  },
  container: {
    backgroundColor: tokens.colors.charcoal,
    flex: 1,
    justifyContent: 'center',
    padding: tokens.space.lg,
  },
  copy: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 17,
    lineHeight: 26,
  },
  cta: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: tokens.colors.magenta,
    borderRadius: 16,
    marginTop: tokens.space.md,
    paddingHorizontal: tokens.space.lg,
    paddingVertical: tokens.space.md,
  },
  ctaPressed: {
    transform: [{ scale: 0.98 }],
  },
  ctaText: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.body,
    fontSize: 16,
    fontWeight: '800',
  },
  hero: {
    gap: tokens.space.md,
  },
  kicker: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.body,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
});
