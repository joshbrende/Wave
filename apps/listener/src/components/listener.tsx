import { useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';

import { shouldShowCommissionBadge, type CatalogTrack, type ChartTrack } from '../api/listener';
import { tokens } from '../theme/tokens';

type TrackLike = (CatalogTrack | ChartTrack) & {
  artwork?: ImageSourcePropType;
  artworkUrl?: string | null;
};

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

export function MadeWithBadge({ name }: { name: string }) {
  return <Text style={[styles.badge, styles.aiBadge]}>{`Made with ${name}`}</Text>;
}

export function CommissionBadge() {
  return <Text style={[styles.badge, styles.commissionBadge]}>Commission</Text>;
}

export function TrackCard({ cta = 'Open track', rank, track }: TrackCardProps) {
  const router = useRouter();
  const creatorName = track.creator?.displayName ?? track.partner?.name ?? 'Wave creator';
  const categoryNames = track.categories?.map((category) => category.name).join(' / ');

  return (
    <Pressable
      onPress={() =>
        router.push({
          params: { id: track.id },
          pathname: '/album/[id]',
        })
      }
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.row}>
        {track.artwork ? (
          <Image source={track.artwork} style={styles.art} />
        ) : track.artworkUrl ? (
          <Image source={{ uri: track.artworkUrl }} style={styles.art} />
        ) : (
          <View style={[styles.art, styles.artFallback]}>
            <Text style={styles.artFallbackText}>{(track.title?.[0] || 'W').toUpperCase()}</Text>
          </View>
        )}
        <View style={styles.metaCol}>
          <View style={styles.cardTop}>
            {rank ? <Text style={styles.rank}>#{rank}</Text> : null}
            <Text numberOfLines={2} style={styles.cardTitle}>
              {track.title}
            </Text>
          </View>

          <Text style={styles.creator}>{creatorName}</Text>
          {categoryNames ? <Text style={styles.meta}>{categoryNames}</Text> : null}

          <View style={styles.badges}>
            {track.generationPlatform?.name ? (
              <MadeWithBadge name={track.generationPlatform.name} />
            ) : track.aiOrigin ? (
              <AiOriginBadge />
            ) : null}
            {shouldShowCommissionBadge(track.status) ? <CommissionBadge /> : null}
          </View>

          <Text style={styles.cta}>{cta}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  aiBadge: {
    borderColor: tokens.colors.primary,
    color: tokens.colors.primary,
  },
  art: {
    borderRadius: 14,
    height: 88,
    width: 88,
  },
  artFallback: {
    alignItems: 'center',
    backgroundColor: '#1A1A1A',
    justifyContent: 'center',
  },
  artFallbackText: {
    color: tokens.colors.primary,
    fontFamily: tokens.fonts.display,
    fontSize: 28,
  },
  badge: {
    borderRadius: tokens.radius.pill,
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
    backgroundColor: tokens.colors.card,
    borderColor: tokens.colors.border,
    borderRadius: tokens.radius.card,
    borderWidth: 1,
    padding: tokens.space.md,
  },
  cardPressed: {
    transform: [{ scale: 0.99 }],
  },
  cardTitle: {
    color: tokens.colors.foreground,
    flex: 1,
    fontFamily: tokens.fonts.display,
    fontSize: 18,
  },
  cardTop: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: tokens.space.sm,
  },
  commissionBadge: {
    borderColor: tokens.colors.muted,
    color: tokens.colors.muted,
  },
  copy: {
    color: tokens.colors.muted,
    fontFamily: tokens.fonts.body,
    fontSize: 16,
    lineHeight: 24,
  },
  creator: {
    color: tokens.colors.muted,
    fontFamily: tokens.fonts.body,
    fontSize: 15,
  },
  cta: {
    color: tokens.colors.primary,
    fontFamily: tokens.fonts.bodyBold,
    fontSize: 13,
    letterSpacing: 1.2,
    marginTop: tokens.space.sm,
    textTransform: 'uppercase',
  },
  eyebrow: {
    color: tokens.colors.primary,
    fontFamily: tokens.fonts.bodyBold,
    fontSize: 12,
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
  metaCol: {
    flex: 1,
    gap: 2,
  },
  rank: {
    color: tokens.colors.primary,
    fontFamily: tokens.fonts.display,
    fontSize: 18,
  },
  row: {
    flexDirection: 'row',
    gap: tokens.space.md,
  },
  title: {
    color: tokens.colors.foreground,
    fontFamily: tokens.fonts.display,
    fontSize: 36,
    letterSpacing: -1,
  },
});
