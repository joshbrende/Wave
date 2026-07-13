import { useAuth, useUser } from '@clerk/clerk-expo';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tokens } from '../../src/theme/tokens';

export default function ProfileScreen() {
  const { signOut } = useAuth();
  const { user } = useUser();

  return (
    <View style={styles.container}>
      <Text style={styles.kicker}>Profile</Text>
      <Text style={styles.title}>{user?.primaryEmailAddress?.emailAddress ?? 'Wavelength listener'}</Text>
      <Text style={styles.badge}>Free listener</Text>
      <Text style={styles.copy}>Subscription tier and listener settings arrive in a later task.</Text>

      <Pressable onPress={() => void signOut()} style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}>
        <Text style={styles.buttonText}>Sign out</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderColor: tokens.colors.yellow,
    borderRadius: 999,
    borderWidth: 1,
    color: tokens.colors.yellow,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.4,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.sm,
    textTransform: 'uppercase',
  },
  button: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: tokens.colors.magenta,
    borderRadius: 14,
    marginTop: tokens.space.md,
    paddingHorizontal: tokens.space.lg,
    paddingVertical: tokens.space.md,
  },
  buttonPressed: {
    transform: [{ scale: 0.98 }],
  },
  buttonText: {
    color: tokens.colors.white,
    fontSize: 16,
    fontWeight: '800',
  },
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
    fontSize: 30,
    fontWeight: '900',
  },
});
