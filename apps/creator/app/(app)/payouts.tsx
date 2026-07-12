import { useAuth } from '@clerk/clerk-expo';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { createApiClient } from '../../src/api/client';
import { CreatorPayouts, LedgerStatus, getCreatorPayouts } from '../../src/api/creator';
import { tokens } from '../../src/theme/tokens';

const STATUSES: Array<{ label: string; status: LedgerStatus }> = [
  { label: 'Pending', status: 'PENDING' },
  { label: 'Payable', status: 'PAYABLE' },
  { label: 'Paid', status: 'PAID' },
  { label: 'Held', status: 'HELD' },
  { label: 'Refunded', status: 'REFUNDED' },
];

function formatCents(cents: number) {
  return new Intl.NumberFormat('en-US', {
    currency: 'USD',
    style: 'currency',
  }).format(cents / 100);
}

export default function PayoutsScreen() {
  const { getToken } = useAuth();
  const [payouts, setPayouts] = useState<CreatorPayouts | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const api = useMemo(
    () =>
      createApiClient({
        baseUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000',
        getToken,
      }),
    [getToken],
  );

  const loadPayouts = useCallback(async () => {
    setLoading(true);
    setMessage(null);

    try {
      setPayouts(await getCreatorPayouts(api));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load payouts.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void loadPayouts();
  }, [loadPayouts]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Payouts</Text>
      <Text style={styles.copy}>
        Track creator ledger totals while Stripe Connect onboarding is being prepared.
      </Text>
      <Text style={styles.note}>
        Wavelength tracks are AI-origin by design. Payouts are scoped to verified creator attribution,
        not generated personas.
      </Text>

      <View style={styles.alert}>
        <Text style={styles.alertTitle}>Stripe Connect coming next</Text>
        <Text style={styles.copy}>
          This phase shows payout readiness only. Connect onboarding will unlock transfers after
          verification.
        </Text>
        <Pressable
          onPress={() => Alert.alert('Coming soon', 'Stripe Connect lands in a follow-up.')}
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
        >
          <Text style={styles.buttonText}>Connect with Stripe</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        {loading ? <ActivityIndicator color={tokens.colors.magenta} /> : null}
        {message ? <Text style={styles.message}>{message}</Text> : null}

        {!loading && payouts
          ? STATUSES.map((item) => (
              <View key={item.status} style={styles.row}>
                <Text style={styles.label}>{item.label}</Text>
                <Text style={styles.value}>{formatCents(payouts.totals[item.status] ?? 0)}</Text>
              </View>
            ))
          : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  alert: {
    backgroundColor: '#24152B',
    borderColor: tokens.colors.yellow,
    borderRadius: 22,
    borderWidth: 1,
    gap: tokens.space.sm,
    padding: tokens.space.lg,
  },
  alertTitle: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 20,
    fontWeight: '800',
  },
  button: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: tokens.colors.magenta,
    borderRadius: 14,
    marginTop: tokens.space.sm,
    paddingHorizontal: tokens.space.lg,
    paddingVertical: tokens.space.md,
  },
  buttonPressed: {
    transform: [{ scale: 0.98 }],
  },
  buttonText: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 15,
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
  label: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.display,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  message: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.body,
    fontSize: 14,
    lineHeight: 20,
  },
  note: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.body,
    fontSize: 14,
    lineHeight: 20,
  },
  row: {
    alignItems: 'center',
    borderBottomColor: '#3A2A42',
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: tokens.space.md,
  },
  title: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 32,
    fontWeight: '800',
  },
  value: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 22,
    fontWeight: '900',
  },
});
