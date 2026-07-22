import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  canShowWinner,
  isVotingOpen,
  useCommissionApi,
  type CommissionCampaign,
} from '../../../src/api/commissioning';
import { useListenerApi } from '../../../src/api/listener';
import { BrandHeader } from '../../../src/components/listener';
import { tokens } from '../../../src/theme/tokens';

const BOOST_AMOUNT_CENTS = 500;

export default function CommissionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const commissionApi = useCommissionApi();
  const listenerApi = useListenerApi();
  const [campaign, setCampaign] = useState<CommissionCampaign | null>(null);
  const [trackTitle, setTrackTitle] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [actingEntryId, setActingEntryId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const campaignId = Array.isArray(id) ? id[0] : id;

  const loadCampaign = useCallback(async () => {
    if (!campaignId) {
      setError('Campaign id is missing');
      setLoading(false);
      return;
    }

    setError(null);

    try {
      const nextCampaign = await commissionApi.getCampaign(campaignId);
      setCampaign(nextCampaign);

      try {
        const track = await listenerApi.getTrack(nextCampaign.trackId);
        setTrackTitle(track.title);
      } catch {
        setTrackTitle(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load campaign');
    } finally {
      setLoading(false);
    }
  }, [campaignId, commissionApi, listenerApi]);

  useEffect(() => {
    void loadCampaign();
  }, [loadCampaign]);

  async function onVote(shortlistEntryId: string) {
    if (!campaignId || actingEntryId) {
      return;
    }

    setActingEntryId(shortlistEntryId);
    setMessage(null);

    try {
      const updated = await commissionApi.castVote(campaignId, shortlistEntryId);
      setCampaign(updated);
      setMessage('Vote recorded.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not record vote.');
    } finally {
      setActingEntryId(null);
    }
  }

  function onBoost(shortlistEntryId: string, artistName: string) {
    if (!campaignId || actingEntryId) {
      return;
    }

    Alert.alert(
      'Boost this artist',
      `Pay $${(BOOST_AMOUNT_CENTS / 100).toFixed(0)} to boost ${artistName}. Local builds use a payment stub (no real charge) until Paynow/Stripe is connected.`,
      [
        { style: 'cancel', text: 'Cancel' },
        {
          text: 'Continue to checkout',
          onPress: () => void submitBoost(shortlistEntryId),
        },
      ],
    );
  }

  async function submitBoost(shortlistEntryId: string) {
    if (!campaignId) {
      return;
    }

    setActingEntryId(shortlistEntryId);
    setMessage(null);

    try {
      const checkout = await commissionApi.createBoost(
        campaignId,
        shortlistEntryId,
        BOOST_AMOUNT_CENTS,
      );
      await WebBrowser.openBrowserAsync(checkout.checkoutUrl);
      await loadCampaign();
      setMessage('If you completed payment, your boost will appear after Stripe confirms.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not start boost checkout.');
    } finally {
      setActingEntryId(null);
    }
  }

  const votingOpen = campaign ? isVotingOpen(campaign) : false;
  const showWinner = campaign ? canShowWinner(campaign) : false;

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.container}>
      <BrandHeader
        copy={trackTitle ? `Ballot for ${trackTitle}` : 'Commission ballot'}
        eyebrow="Commission vote"
        title={trackTitle ?? 'Active campaign'}
      />

      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>
          {showWinner ? 'Commission revealed' : 'Commissioned artist TBA'}
        </Text>
        <Text style={styles.bannerCopy}>
          {showWinner && campaign?.winner
            ? `Winner: ${campaign.winner.displayName}`
            : 'The winning artist stays secret until the commissioned release is published.'}
        </Text>
      </View>

      {loading ? <ActivityIndicator color={tokens.colors.magenta} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}

      {campaign?.shortlist.map((entry) => {
        const tally = campaign.tallies[entry.id] ?? 0;

        return (
          <View key={entry.id} style={styles.entry}>
            <View style={styles.entryHeader}>
              <Text style={styles.entryName}>{entry.displayName}</Text>
              <Text style={styles.entryTally}>{tally} pts</Text>
            </View>

            {entry.declined ? <Text style={styles.declined}>Declined</Text> : null}

            {votingOpen && !entry.declined ? (
              <View style={styles.actions}>
                <Pressable
                  disabled={actingEntryId === entry.id}
                  onPress={() => void onVote(entry.id)}
                  style={({ pressed }) => [
                    styles.action,
                    styles.voteAction,
                    actingEntryId === entry.id && styles.actionDisabled,
                    pressed && styles.actionPressed,
                  ]}
                >
                  {actingEntryId === entry.id ? (
                    <ActivityIndicator color={tokens.colors.white} />
                  ) : (
                    <Text style={styles.actionText}>Vote</Text>
                  )}
                </Pressable>

                <Pressable
                  disabled={actingEntryId === entry.id}
                  onPress={() => onBoost(entry.id, entry.displayName)}
                  style={({ pressed }) => [
                    styles.action,
                    styles.boostAction,
                    actingEntryId === entry.id && styles.actionDisabled,
                    pressed && styles.actionPressed,
                  ]}
                >
                  <Text style={styles.actionText}>Boost</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  action: {
    alignItems: 'center',
    borderRadius: 12,
    flex: 1,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.sm,
  },
  actionDisabled: {
    opacity: 0.6,
  },
  actionPressed: {
    transform: [{ scale: 0.98 }],
  },
  actionText: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.body,
    fontSize: 14,
    fontWeight: '800',
  },
  actions: {
    flexDirection: 'row',
    gap: tokens.space.sm,
  },
  banner: {
    backgroundColor: '#242424',
    borderColor: tokens.colors.yellow,
    borderRadius: 18,
    borderWidth: 1,
    gap: tokens.space.xs,
    padding: tokens.space.md,
  },
  bannerCopy: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 14,
    lineHeight: 20,
  },
  bannerTitle: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.body,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  boostAction: {
    backgroundColor: tokens.colors.orange,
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
  declined: {
    color: tokens.colors.red,
    fontFamily: tokens.fonts.body,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  entry: {
    backgroundColor: '#242424',
    borderColor: tokens.colors.purple,
    borderRadius: 18,
    borderWidth: 1,
    gap: tokens.space.sm,
    padding: tokens.space.md,
  },
  entryHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  entryName: {
    color: tokens.colors.white,
    flex: 1,
    fontFamily: tokens.fonts.display,
    fontSize: 18,
    fontWeight: '800',
  },
  entryTally: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.body,
    fontSize: 14,
    fontWeight: '800',
  },
  error: {
    color: tokens.colors.orange,
    fontFamily: tokens.fonts.body,
    fontSize: 15,
  },
  message: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.body,
    fontSize: 14,
  },
  voteAction: {
    backgroundColor: tokens.colors.magenta,
  },
});
