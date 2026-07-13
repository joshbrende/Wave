import { Link } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useCommissionApi, type CommissionCampaign } from '../../src/api/commissioning';
import { useListenerApi } from '../../src/api/listener';
import { BrandHeader } from '../../src/components/listener';
import { tokens } from '../../src/theme/tokens';

type CampaignCard = CommissionCampaign & {
  trackTitle?: string;
};

export default function CommissionScreen() {
  const commissionApi = useCommissionApi();
  const listenerApi = useListenerApi();
  const [campaigns, setCampaigns] = useState<CampaignCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCampaigns = useCallback(async () => {
    setError(null);

    try {
      const active = await commissionApi.listActiveCampaigns();
      const enriched = await Promise.all(
        active.map(async (campaign) => {
          try {
            const track = await listenerApi.getTrack(campaign.trackId);
            return { ...campaign, trackTitle: track.title };
          } catch {
            return { ...campaign, trackTitle: undefined };
          }
        }),
      );
      setCampaigns(enriched);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load commission campaigns');
    }
  }, [commissionApi, listenerApi]);

  useEffect(() => {
    let active = true;

    loadCampaigns()
      .catch(() => undefined)
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [loadCampaigns]);

  async function onRefresh() {
    setRefreshing(true);
    await loadCampaigns();
    setRefreshing(false);
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl onRefresh={() => void onRefresh()} refreshing={refreshing} tintColor={tokens.colors.magenta} />}
      style={styles.container}
    >
      <BrandHeader
        copy="Vote on curated artist shortlists. The commissioned artist stays secret until release."
        eyebrow="Commission"
        title="Pick the next voice."
      />

      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>Artist identity is TBA</Text>
        <Text style={styles.bannerCopy}>
          Winner names are hidden until the commissioned release drops.
        </Text>
      </View>

      {loading ? <ActivityIndicator color={tokens.colors.magenta} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {!loading && !error && campaigns.length === 0 ? (
        <Text style={styles.empty}>No active commission campaigns right now.</Text>
      ) : null}

      {campaigns.map((campaign) => (
        <Link
          asChild
          href={{
            params: { id: campaign.id },
            pathname: '/commission/[id]',
          }}
          key={campaign.id}
        >
          <Pressable style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
            <Text style={styles.cardTitle}>{campaign.trackTitle ?? 'Commission track'}</Text>
            <Text style={styles.cardMeta}>
              {campaign.shortlist.length} artists on ballot · voting open
            </Text>
            <Text style={styles.cardCta}>Open ballot</Text>
          </Pressable>
        </Link>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
  card: {
    backgroundColor: '#242424',
    borderColor: tokens.colors.purple,
    borderRadius: 22,
    borderWidth: 1,
    gap: tokens.space.sm,
    padding: tokens.space.md,
  },
  cardCta: {
    color: tokens.colors.orange,
    fontFamily: tokens.fonts.body,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginTop: tokens.space.xs,
    textTransform: 'uppercase',
  },
  cardMeta: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 14,
  },
  cardPressed: {
    transform: [{ scale: 0.99 }],
  },
  cardTitle: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 20,
    fontWeight: '900',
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
  empty: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 15,
  },
  error: {
    color: tokens.colors.orange,
    fontFamily: tokens.fonts.body,
    fontSize: 15,
  },
});
