import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  closeCampaignAction,
  declineWinnerAction,
  releaseCampaignAction,
} from '@/src/lib/actions';
import { fetchAdminCampaign } from '@/src/lib/admin-data';
import { ActionForm, SimpleActionButton } from '@/src/components/FormFeedback';
import { StatusPill } from '@/src/components/StatusPill';
import shellStyles from '@/src/components/admin-shell.module.css';
import styles from '@/src/components/admin-pages.module.css';

type CommissionDetailPageProps = {
  params: Promise<{ id: string }>;
};

function formatDate(value: string | null) {
  if (!value) {
    return '—';
  }

  return new Date(value).toLocaleString();
}

export default async function CommissionDetailPage({ params }: CommissionDetailPageProps) {
  const { id } = await params;

  let campaign;
  try {
    campaign = await fetchAdminCampaign(id);
  } catch {
    notFound();
  }

  const showWinner =
    campaign.winner &&
    (campaign.status === 'artist_confirmed' || campaign.status === 'released');

  return (
    <section>
      <div className={styles.pageHeader}>
        <div>
          <h1 className={shellStyles.pageTitle}>Campaign {campaign.id.slice(0, 8)}…</h1>
          <p className={styles.pageLead}>Track {campaign.trackId}</p>
        </div>
        <Link href="/commission" className={styles.buttonSecondary}>
          Back to list
        </Link>
      </div>

      <div className={styles.metaList}>
        <div>
          Status: <StatusPill status={campaign.status} />
        </div>
        <div>
          Voting closes: <strong>{formatDate(campaign.votingClosesAt)}</strong>
        </div>
        <div>
          Created: <strong>{formatDate(campaign.createdAt)}</strong>
        </div>
        <div>
          Updated: <strong>{formatDate(campaign.updatedAt)}</strong>
        </div>
      </div>

      {showWinner ? (
        <div className={styles.winnerBox}>
          <div className={styles.winnerLabel}>Admin-only winner</div>
          <p className={styles.winnerName}>{campaign.winner?.displayName}</p>
        </div>
      ) : null}

      <div className={styles.panel}>
        <h2 className={styles.panelTitle}>Shortlist & tallies</h2>
        <div className={styles.shortlist}>
          {campaign.shortlist.map((entry) => (
            <div key={entry.id} className={styles.shortlistItem}>
              <span>
                {entry.displayName}
                {entry.declined ? ' (declined)' : ''}
              </span>
              <span className={styles.tally}>{campaign.tallies[entry.id] ?? 0}</span>
            </div>
          ))}
        </div>
      </div>

      {campaign.status === 'voting_open' ? (
        <div className={styles.panel}>
          <h2 className={styles.panelTitle}>Close voting</h2>
          <p className={styles.hint}>
            Tallies votes and boosts, confirms the winner secretly, and moves to artist
            confirmed.
          </p>
          <SimpleActionButton
            label="Close campaign"
            action={() => closeCampaignAction(id)}
          />
        </div>
      ) : null}

      {campaign.status === 'artist_confirmed' ? (
        <>
          <div className={styles.panel}>
            <h2 className={styles.panelTitle}>Decline winner</h2>
            <p className={styles.hint}>
              Offer the next shortlist entrant or void the campaign and refund boosts.
            </p>
            <SimpleActionButton
              label="Decline winner"
              action={() => declineWinnerAction(id)}
              variant="danger"
            />
          </div>

          <div className={styles.panel}>
            <h2 className={styles.panelTitle}>Release commissioned track</h2>
            <ActionForm action={releaseCampaignAction.bind(null, id)}>
              <label className={styles.field}>
                <span className={styles.label}>Release title</span>
                <input className={styles.input} name="releaseTitle" required />
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Media object key (optional)</span>
                <input className={styles.input} name="objectKey" />
              </label>
              <div className={styles.buttonRow}>
                <button type="submit" className={styles.button}>
                  Release & reveal winner
                </button>
              </div>
            </ActionForm>
          </div>
        </>
      ) : null}
    </section>
  );
}
