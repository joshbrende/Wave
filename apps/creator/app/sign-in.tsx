import { useSignIn } from '@clerk/clerk-expo';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { tokens } from '../src/theme/tokens';

function getErrorMessage(error: unknown) {
  if (typeof error === 'object' && error && 'errors' in error) {
    const clerkError = error as { errors?: Array<{ longMessage?: string; message?: string }> };
    return clerkError.errors?.[0]?.longMessage || clerkError.errors?.[0]?.message || 'Sign-in failed';
  }

  return error instanceof Error ? error.message : 'Sign-in failed';
}

export default function SignInScreen() {
  const router = useRouter();
  const { isLoaded, signIn, setActive } = useSignIn();
  const [emailAddress, setEmailAddress] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSignInPress() {
    if (!isLoaded || submitting) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const result = await signIn.create({
        identifier: emailAddress,
        password,
      });

      if (result.status === 'complete') {
        await setActive({ session: result.createdSessionId });
        router.replace('/(app)/home');
        return;
      }

      setError('Additional Clerk verification is required before sign-in can complete.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.select({ ios: 'padding', default: undefined })}
      style={styles.container}
    >
      <View style={styles.card}>
        <Text style={styles.kicker}>Creator Portal</Text>
        <Text style={styles.title}>Sign in to Wavelength</Text>
        <Text style={styles.copy}>Claim tracks, manage releases, and read your creator stats.</Text>

        <TextInput
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          onChangeText={setEmailAddress}
          placeholder="creator@example.com"
          placeholderTextColor={tokens.colors.muted}
          style={styles.input}
          textContentType="emailAddress"
          value={emailAddress}
        />
        <TextInput
          autoCapitalize="none"
          onChangeText={setPassword}
          placeholder="Password"
          placeholderTextColor={tokens.colors.muted}
          secureTextEntry
          style={styles.input}
          textContentType="password"
          value={password}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable
          disabled={!emailAddress || !password || submitting}
          onPress={onSignInPress}
          style={({ pressed }) => [
            styles.button,
            (!emailAddress || !password || submitting) && styles.buttonDisabled,
            pressed && styles.buttonPressed,
          ]}
        >
          {submitting ? (
            <ActivityIndicator color={tokens.colors.white} />
          ) : (
            <Text style={styles.buttonText}>Sign in</Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    backgroundColor: tokens.colors.magenta,
    borderRadius: 12,
    marginTop: tokens.space.md,
    paddingVertical: tokens.space.md,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonPressed: {
    transform: [{ scale: 0.98 }],
  },
  buttonText: {
    color: tokens.colors.white,
    fontSize: 16,
    fontWeight: '700',
  },
  card: {
    backgroundColor: '#242424',
    borderColor: tokens.colors.purple,
    borderRadius: 24,
    borderWidth: 1,
    gap: tokens.space.md,
    padding: tokens.space.lg,
    width: '100%',
  },
  container: {
    backgroundColor: tokens.colors.charcoal,
    flex: 1,
    justifyContent: 'center',
    padding: tokens.space.lg,
  },
  copy: {
    color: tokens.colors.beige,
    fontSize: 16,
    lineHeight: 24,
  },
  error: {
    color: tokens.colors.orange,
    fontSize: 14,
  },
  input: {
    backgroundColor: '#111111',
    borderColor: tokens.colors.muted,
    borderRadius: 12,
    borderWidth: 1,
    color: tokens.colors.white,
    fontSize: 16,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.md,
  },
  kicker: {
    color: tokens.colors.yellow,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  title: {
    color: tokens.colors.white,
    fontSize: 32,
    fontWeight: '800',
  },
});
