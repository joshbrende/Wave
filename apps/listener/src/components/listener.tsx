import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { shouldShowCommissionBadge, type CatalogTrack, type ChartTrack } from '../api/listener';
import { tokens } from '../theme/tokens';

type TrackLike = CatalogTrack | ChartTrack;

type BrandHeaderProps = {
  eyebrow: string;
  title: string;
  copy?: string;
};

type TrackCardProps = {
  cta?: string;
  rank?: number;
  track: TrackLike;
};

export function BrandHeader({ copy, eyebrow, title }: BrandHeaderProps) {
  return (
    <View style={styles.header}>
      <Text style={styles.eyebrow}>{eyebrow}</Text>
      <Text style={styles.title}>{title}</Text>
      {copy ? <Text style={styles.copy}>{copy}</Text> : null}
    </View>
  );
}

export function AiOriginBadge() {
  return <Text style={[styles.badge, styles.aiBadge]}>AI origin</Text>;
}

export function CommissionBadge() {
  return <Text style={[styles.badge, styles.commissionBadge]}>Commission</Text>;
}

export function TrackCard({ cta = 'Open track', rank, track }: TrackCardProps) {
  const router = useRouter();
  const creatorName = track.creator?.displayName ?? track.partner?.name ?? 'Wavelength creator';
  const categoryNames = track.categories?.map((category) => category.name).join(' / ');

  return (
    <Pressable
      onPress={() =>
        router.push({
          params: { id: track.id },
          pathname: '/track/[id]',
        })
      }
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.cardTop}>
        {rank ? <Text style={styles.rank}>#{rank}</Text> : null}
        <Text style={styles.cardTitle}>{track.title}</Text>
      </View>

      <Text style={styles.creator}>{creatorName}</Text>
      {categoryNames ? <Text style={styles.meta}>{categoryNames}</Text> : null}

      <View style={styles.badges}>
        {track.aiOrigin ? <AiOriginBadge /> : null}
        {shouldShowCommissionBadge(track.status) ? <CommissionBadge /> : null}
      </View>

      <Text style={styles.cta}>{cta}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  aiBadge: {
    borderColor: tokens.colors.magenta,
    color: tokens.colors.magenta,
  },
  badge: {
    borderRadius: 999,
    borderWidth: 1,
    fontFamily: tokens.fonts.body,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
    paddingHorizontal: tokens.space.sm,
    paddingVertical: tokens.space.xs,
    textTransform: 'uppercase',
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space.sm,
    marginTop: tokens.space.sm,
  },
  card: {
    backgroundColor: '#242424',
    borderColor: tokens.colors.purple,
    borderRadius: 22,
    borderWidth: 1,
    gap: tokens.space.sm,
    padding: tokens.space.md,
  },
  cardPressed: {
    transform: [{ scale: 0.99 }],
  },
  cardTitle: {
    color: tokens.colors.white,
    flex: 1,
    fontFamily: tokens.fonts.display,
    fontSize: 20,
    fontWeight: '900',
  },
  cardTop: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: tokens.space.sm,
  },
  commissionBadge: {
    borderColor: tokens.colors.yellow,
    color: tokens.colors.yellow,
  },
  copy: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 16,
    lineHeight: 24,
  },
  creator: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 15,
  },
  cta: {
    color: tokens.colors.orange,
    fontFamily: tokens.fonts.body,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginTop: tokens.space.sm,
    textTransform: 'uppercase',
  },
  eyebrow: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.body,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  header: {
    gap: tokens.space.sm,
  },
  meta: {
    color: tokens.colors.muted,
    fontFamily: tokens.fonts.body,
    fontSize: 13,
  },
  rank: {
    color: tokens.colors.yellow,
    fontFamily: tokens.fonts.display,
    fontSize: 18,
    fontWeight: '900',
  },
  title: {
    color: tokens.colors.white,
    fontFamily: tokens.fonts.display,
    fontSize: 36,
    fontWeight: '900',
    letterSpacing: -1,
  },
});
