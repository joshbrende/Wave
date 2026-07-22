import { Badge } from '@/components/ui/badge';
import { ROLE_META, type WaveRole } from '@/src/lib/roles';
import { cn } from '@/lib/utils';

type RoleMetaTone = (typeof ROLE_META)[WaveRole]['tone'];

const TONE_CLASS: Record<RoleMetaTone, string> = {
  default: 'border-border bg-secondary text-secondary-foreground',
  primary: 'border-primary/30 bg-primary/10 text-primary',
  success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  warning: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300',
  muted: 'border-border bg-muted text-muted-foreground',
};

export function RoleBadge({
  role,
  className,
}: {
  role: string;
  className?: string;
}) {
  const meta = ROLE_META[role as WaveRole];
  const label = meta?.label ?? role.replace(/_/g, ' ');
  const tone = meta?.tone ?? 'muted';

  return (
    <Badge variant="outline" className={cn('font-medium capitalize', TONE_CLASS[tone], className)}>
      {label}
    </Badge>
  );
}

export function RoleList({ roles }: { roles: string[] }) {
  if (roles.length === 0) {
    return <RoleBadge role="LISTENER" />;
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {roles.map((role) => (
        <RoleBadge key={role} role={role} />
      ))}
    </div>
  );
}
