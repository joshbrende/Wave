import Link from 'next/link';
import { type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export function PageHeader({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">Wave</p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground md:text-4xl">
          {title}
        </h1>
        {hint ? <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">{hint}</p> : null}
      </div>
      {action ? <div className="flex items-center gap-2">{action}</div> : null}
    </div>
  );
}

export function SectionHeader({
  title,
  hint,
}: {
  title: string;
  hint?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
      <h2 className="font-display text-xl font-bold tracking-tight">{title}</h2>
      {hint ? <span className="text-sm text-muted-foreground">{hint}</span> : null}
    </div>
  );
}

export function FeatureStrip({
  items,
}: {
  items: Array<{ title: string; body: string }>;
}) {
  return (
    <section className="mb-8 grid gap-3 md:grid-cols-3">
      {items.map((item) => (
        <Card key={item.title}>
          <CardHeader>
            <CardTitle>{item.title}</CardTitle>
            <CardDescription>{item.body}</CardDescription>
          </CardHeader>
        </Card>
      ))}
    </section>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <Card>
      <CardContent className="py-6 text-sm text-muted-foreground [&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-foreground">
        {children}
      </CardContent>
    </Card>
  );
}

export function FilterChip({
  href,
  active,
  children,
}: {
  href: string;
  active?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'inline-flex h-8 items-center rounded-md border px-3 text-xs font-semibold transition-colors',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-background text-foreground hover:bg-muted',
      )}
    >
      {children}
    </Link>
  );
}

export function CampaignCard({
  href,
  status,
  title,
  subtitle,
  chips,
  extraBadges,
}: {
  href: string;
  status: string;
  title: string;
  subtitle: string;
  chips: string[];
  extraBadges?: string[];
}) {
  return (
    <Link href={href} className="block">
      <Card className="h-full transition-colors hover:border-primary">
        <CardHeader>
          <div className="mb-2 flex flex-wrap gap-1.5">
            <Badge>{status}</Badge>
            {extraBadges?.map((label) => (
              <Badge key={label} variant="secondary">
                {label}
              </Badge>
            ))}
          </div>
          <CardTitle className="text-lg">{title}</CardTitle>
          <CardDescription>{subtitle}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-1.5">
            {chips.map((chip, index) => (
              <Badge key={`${chip}-${index}`} variant="outline">
                {chip}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export function InfoPanel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
        <CardDescription className="space-y-2 text-sm leading-relaxed [&_a]:font-medium [&_a]:text-primary [&_a]:underline-offset-4 hover:[&_a]:underline">
          {children}
        </CardDescription>
      </CardHeader>
    </Card>
  );
}
