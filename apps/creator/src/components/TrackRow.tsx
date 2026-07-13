import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { CreatorTrack } from '../api/creator';
import { tokens } from '../theme/tokens';
import { AiOriginBadge } from './AiOriginBadge';
import { CommissionStatusBadge } from './CommissionStatusBadge';

type TrackRowProps = {
  actionLabel?: string;
  actionLoading?: boolean;
  onAction?: () => void;
  track: CreatorTrack;
};

function formatStatus(status: string) {
  return status.replace(/_/g, ' ').toLowerCase();
}

export function TrackRow({ actionLabel, actionLoading, onAction, track }: TrackRowProps) {
  const partnerName = track.partner?.brandingName || track.partner?.name;

  return (
    <View style={styles.row}>
      <View style={styles.header}>
        <Text style={styles.title}>{track.title}</Text>
        <Text style={styles.status}>{formatStatus(track.status)}</Text>
      </View>

      {partnerName ? <Text style={styles.partner}>Partner: {partnerName}</Text> : null}

      <View style={styles.footer}>
        <View style={styles.badges}>
          <AiOriginBadge aiOrigin={track.aiOrigin} />
          <CommissionStatusBadge commission={track.commission} />
        </View>
        {actionLabel && onAction ? (
          <Pressable
            disabled={actionLoading}
            onPress={onAction}
            style={({ pressed }) => [
              styles.action,
              actionLoading && styles.actionDisabled,
              pressed && styles.actionPressed,
            ]}
          >
            {actionLoading ? (
              <ActivityIndicator color={tokens.colors.white} />
            ) : (
              <Text style={styles.actionText}>{actionLabel}</Text>
            )}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  action: {
    backgroundColor: tokens.colors.magenta,
    borderRadius: 12,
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
    fontSize: 14,
    fontWeight: '800',
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space.sm,
    flex: 1,
  },
  footer: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: tokens.space.sm,
    justifyContent: 'space-between',
  },
  header: {
    gap: tokens.space.xs,
  },
  partner: {
    color: tokens.colors.beige,
    fontSize: 14,
  },
  row: {
    backgroundColor: '#242424',
    borderColor: tokens.colors.purple,
    borderRadius: 18,
    borderWidth: 1,
    gap: tokens.space.md,
    padding: tokens.space.md,
  },
  status: {
    color: tokens.colors.yellow,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  title: {
    color: tokens.colors.white,
    fontSize: 20,
    fontWeight: '800',
  },
});
