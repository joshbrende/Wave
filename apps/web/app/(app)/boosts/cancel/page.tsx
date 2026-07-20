import Link from 'next/link';
import { auth } from '@clerk/nextjs/server';
import { InfoPanel } from '@/src/components/PageChrome';
import { fetchBoost } from '@/src/lib/server-api';

type Props = {
  searchParams: Promise<{ boostId?: string; campaignId?: string }>;
};

export default async function BoostCancelPage({ searchParams }: Props) {
  const params = await searchParams;
  const { userId } = await auth();

  let campaignId = params.campaignId?.trim() || null;
  if (!campaignId && params.boostId && userId) {
    try {
      const boost = await fetchBoost(params.boostId);
      campaignId = boost.campaignId;
    } catch {
      /* fall through */
    }
  }

  const momentHref = campaignId ? `/commission/${campaignId}` : '/commission';

  return (
    <InfoPanel title="Checkout canceled">
      <p>No charge was made. Return to the Moment to try boosting again.</p>
      {params.boostId ? <p>Reference: {params.boostId}</p> : null}
      <p>
        <Link href={momentHref}>
          {campaignId ? 'Back to Moment' : 'Commission desk'}
        </Link>
        {' · '}
        <Link href="/discover">Discover</Link>
      </p>
    </InfoPanel>
  );
}
