import Link from 'next/link';
import { auth } from '@clerk/nextjs/server';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, PageHeader } from '@/src/components/PageChrome';
import { getCreatorPayouts } from '@/src/lib/server-api';

export const dynamic = 'force-dynamic';

const STATUSES = ['PENDING', 'PAYABLE', 'PAID', 'HELD', 'REFUNDED'] as const;

function formatCents(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export default async function CreatorPayoutsPage() {
  const { userId } = await auth();
  if (!userId) {
    return (
      <EmptyState>
        <Link href="/sign-in" className="text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>{' '}
        to view payouts.
      </EmptyState>
    );
  }

  let payouts = { totals: {} as Record<string, number> };
  let error: string | null = null;

  try {
    payouts = await getCreatorPayouts();
  } catch (err) {
    error = err instanceof Error ? err.message : 'Could not load payouts';
  }

  return (
    <>
      <PageHeader
        title="Payouts"
        hint="Ledger balances from streaming and commission splits"
      />

      {error ? (
        <EmptyState>{error}</EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STATUSES.map((status) => (
            <Card key={status}>
              <CardHeader className="pb-2">
                <CardDescription className="capitalize">{status.toLowerCase()}</CardDescription>
                <CardTitle className="font-display text-2xl">
                  {formatCents(payouts.totals[status] ?? 0)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Creator beneficiary ledger entries in {status} state.
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
