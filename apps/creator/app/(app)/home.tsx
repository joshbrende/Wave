import { Link } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { tokens } from '../../src/theme/tokens';

export default function HomeScreen() {
  const fade = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(fade, {
      duration: 650,
      toValue: 1,
      useNativeDriver: true,
    }).start();

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          duration: 1100,
          toValue: 1.06,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          duration: 1100,
          toValue: 1,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();

    return () => loop.stop();
  }, [fade, pulse]);

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.hero, { opacity: fade }]}>
        <Animated.View style={[styles.badge, { transform: [{ scale: pulse }] }]}>
          <Text style={styles.badgeText}>Wavelength Creator</Text>
        </Animated.View>

        <Text style={styles.brand}>Wavelength</Text>
        <Text style={styles.headline}>Claim the sound. Keep the credit.</Text>
        <Text style={styles.copy}>
          A creator control room for attribution, catalog signal, and payouts without fake-artist
          theater.
        </Text>

        <Link asChild href="/(app)/claims">
          <Pressable style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}>
            <Text style={styles.ctaText}>Start with claims</Text>
          </Pressable>
        </Link>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderColor: tokens.colors.yellow,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.sm,
  },
  badgeText: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.body,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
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
  headline: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -0.5,
    lineHeight: 39,
  },
  hero: {
    gap: tokens.space.md,
  },
});
