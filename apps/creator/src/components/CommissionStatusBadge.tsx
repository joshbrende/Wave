import { StyleSheet, Text } from 'react-native';

import { CreatorCommissionSummary, formatCommissionBadgeLabel } from '../api/creator';
import { tokens } from '../theme/tokens';

type CommissionStatusBadgeProps = {
  commission?: CreatorCommissionSummary | null;
};

export function CommissionStatusBadge({ commission }: CommissionStatusBadgeProps) {
  const label = formatCommissionBadgeLabel(commission);

  if (!label) {
    return null;
  }

  const isReleased = commission?.badge === 'released';

  return (
    <Text style={[styles.badge, isReleased ? styles.released : styles.pending]}>{label}</Text>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: 999,
    borderWidth: 1,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    paddingHorizontal: tokens.space.sm,
    paddingVertical: tokens.space.xs,
    textTransform: 'uppercase',
  },
  pending: {
    borderColor: tokens.colors.yellow,
    color: tokens.colors.yellow,
  },
  released: {
    borderColor: tokens.colors.magenta,
    color: tokens.colors.magenta,
  },
});
