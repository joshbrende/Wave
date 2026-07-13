import { useAuth, useUser } from '@clerk/clerk-expo';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useListenerApi, type ListenerProfile } from '../../src/api/listener';
import { BrandHeader } from '../../src/components/listener';
import { tokens } from '../../src/theme/tokens';

export default function ProfileScreen() {
  const { signOut } = useAuth();
  const { user } = useUser();
  const listenerApi = useListenerApi();
  const [me, setMe] = useState<ListenerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const displayName = me?.displayName || user?.fullName || 'Wavelength listener';
  const email = me?.email || user?.primaryEmailAddress?.emailAddress || 'No email on file';

  useEffect(() => {
    let active = true;
    setLoading(true);

    listenerApi
      .getMe()
      .then((profile) => {
        if (!active) {
          return;
        }
        setMe(profile);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load profile');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [listenerApi]);

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.container}>
      <BrandHeader copy={email} eyebrow="Profile" title={displayName} />

      {loading ? <ActivityIndicator color={tokens.colors.magenta} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.badge}>Free listener</Text>
      <View style={styles.card}>
        <Text style={styles.label}>Roles</Text>
        <Text style={styles.copy}>{me?.roles?.join(', ') || 'LISTENER'}</Text>
      </View>
      <Text style={styles.copy}>Subscription tier and listener settings arrive in a later task.</Text>

      <SignOutButton onPress={() => void signOut()} />
    </ScrollView>
  );
}

function SignOutButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}>
      <Text style={styles.buttonText}>Sign out</Text>
    </Pressable>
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
  card: {
    backgroundColor: '#242424',
    borderColor: tokens.colors.purple,
    borderRadius: 20,
    borderWidth: 1,
    gap: tokens.space.sm,
    padding: tokens.space.md,
  },
  container: {
    backgroundColor: tokens.colors.charcoal,
    flex: 1,
  },
  content: {
    gap: tokens.space.md,
    padding: tokens.space.lg,
    paddingBottom: tokens.space.xl,
  },
  copy: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 16,
    lineHeight: 24,
  },
  error: {
    color: tokens.colors.orange,
    fontFamily: tokens.fonts.body,
    fontSize: 15,
  },
  label: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.body,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
});
