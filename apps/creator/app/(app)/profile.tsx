import { useAuth } from '@clerk/clerk-expo';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { createApiClient } from '../../src/api/client';
import {
  CurrentUser,
  getMe,
  updateCreatorProfile,
  upsertCreatorProfile,
} from '../../src/api/creator';
import { tokens } from '../../src/theme/tokens';

export default function ProfileScreen() {
  const { getToken } = useAuth();
  const [me, setMe] = useState<CurrentUser | null>(null);
  const [bio, setBio] = useState('');
  const [dayJob, setDayJob] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const api = useMemo(
    () =>
      createApiClient({
        baseUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000',
        getToken,
      }),
    [getToken],
  );

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setMessage(null);

    try {
      const currentUser = await getMe(api);
      setMe(currentUser);
      setBio(currentUser.creatorProfile?.bio ?? '');
      setDayJob(currentUser.creatorProfile?.dayJob ?? '');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load profile.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  async function onSave() {
    if (saving) {
      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      const payload = {
        bio: bio.trim(),
        dayJob: dayJob.trim(),
      };
      const profile = me?.creatorProfile
        ? await updateCreatorProfile(api, payload)
        : await upsertCreatorProfile(api, payload);

      setMe((current) => (current ? { ...current, creatorProfile: profile } : current));
      setMessage('Profile saved. Your story is attached to your Wavelength credits.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={tokens.colors.magenta} />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Profile</Text>
      <Text style={styles.copy}>
        Tell listeners who is behind the track, including the day-job story that shaped the sound.
      </Text>

      <View style={styles.card}>
        <Text style={styles.label}>Display name</Text>
        <Text style={styles.displayName}>{me?.displayName || me?.email || 'Wavelength Creator'}</Text>

        <Text style={styles.label}>Bio</Text>
        <TextInput
          multiline
          onChangeText={setBio}
          placeholder="A few lines about your sound..."
          placeholderTextColor={tokens.colors.muted}
          style={[styles.input, styles.multiline]}
          textAlignVertical="top"
          value={bio}
        />

        <Text style={styles.label}>Day-job story</Text>
        <TextInput
          multiline
          onChangeText={setDayJob}
          placeholder="Chef, mechanic, teacher, courier..."
          placeholderTextColor={tokens.colors.muted}
          style={[styles.input, styles.multiline]}
          textAlignVertical="top"
          value={dayJob}
        />

        {message ? <Text style={styles.message}>{message}</Text> : null}

        <Pressable
          disabled={saving}
          onPress={onSave}
          style={({ pressed }) => [
            styles.button,
            saving && styles.buttonDisabled,
            pressed && styles.buttonPressed,
          ]}
        >
          {saving ? (
            <ActivityIndicator color={tokens.colors.white} />
          ) : (
            <Text style={styles.buttonText}>Save profile</Text>
          )}
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    backgroundColor: tokens.colors.magenta,
    borderRadius: 14,
    marginTop: tokens.space.sm,
    paddingVertical: tokens.space.md,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonPressed: {
    transform: [{ scale: 0.98 }],
  },
  buttonText: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 16,
    fontWeight: '800',
  },
  card: {
    backgroundColor: '#242424',
    borderColor: tokens.colors.purple,
    borderRadius: 24,
    borderWidth: 1,
    gap: tokens.space.md,
    padding: tokens.space.lg,
  },
  container: {
    backgroundColor: tokens.colors.charcoal,
    flexGrow: 1,
    gap: tokens.space.md,
    padding: tokens.space.lg,
    paddingTop: tokens.space.xl,
  },
  copy: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 16,
    lineHeight: 24,
  },
  displayName: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 20,
    fontWeight: '800',
  },
  input: {
    backgroundColor: '#111111',
    borderColor: tokens.colors.muted,
    borderRadius: 14,
    borderWidth: 1,
    color: tokens.colors.white,
    fontFamily: tokens.fonts.body,
    fontSize: 16,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.md,
  },
  label: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.display,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  loading: {
    alignItems: 'center',
    backgroundColor: tokens.colors.charcoal,
    flex: 1,
    justifyContent: 'center',
  },
  message: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.body,
    fontSize: 14,
    lineHeight: 20,
  },
  multiline: {
    minHeight: 96,
  },
  title: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 32,
    fontWeight: '800',
  },
});
