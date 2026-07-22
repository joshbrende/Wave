import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  closeCampaignAction,
  declineWinnerAction,
  inviteShortlistAction,
  releaseCampaignAction,
  startProductionAction,
  togglePreCommitAction,
  voidCampaignAction,
} from '@/src/lib/actions';
import { fetchAdminCampaign } from '@/src/lib/admin-data';
import { ActionForm, SimpleActionButton } from '@/src/components/FormFeedback';
import { StatusPill } from '@/src/components/StatusPill';
import shellStyles from '@/src/components/admin-shell.module.css';
import styles from '@/src/components/admin-pages.module.css';

type CommissionDetailPageProps = {
  params: Promise<{ id: string }>;
};

function formatDate(value: string | null | undefined) {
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
    (campaign.status === 'artist_confirmed' ||
      campaign.status === 'in_production' ||
      campaign.status === 'released');

  const canCrm =
    campaign.status !== 'released' && campaign.status !== 'voided';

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
        <h2 className={styles.panelTitle}>Shortlist & CRM</h2>
        <div className={styles.shortlist}>
          {campaign.shortlist.map((entry) => (
            <div key={entry.id} className={styles.shortlistItem}>
              <div>
                <strong>{entry.displayName}</strong>
                <div className={styles.hint}>
                  {entry.preCommitted ? 'Pre-committed · ' : ''}
                  {entry.declined ? 'Declined · ' : ''}
                  {entry.invitedAt
                    ? `Invited ${formatDate(entry.invitedAt)}`
                    : 'Not invited yet'}
                  {' · '}
                  Tally {campaign.tallies[entry.id] ?? 0}
                </div>
              </div>
              {canCrm && !entry.declined ? (
                <div className={styles.buttonRow}>
                  {!entry.invitedAt ? (
                    <SimpleActionButton
                      label="Mark invited"
                      action={() => inviteShortlistAction(id, entry.id)}
                    />
                  ) : null}
                  <SimpleActionButton
                    label={entry.preCommitted ? 'Clear pre-commit' : 'Pre-commit'}
                    action={() =>
                      togglePreCommitAction(id, entry.id, !entry.preCommitted)
                    }
                  />
                </div>
              ) : null}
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
            <h2 className={styles.panelTitle}>Production</h2>
            <p className={styles.hint}>
              Winner accepted outreach — move into recording / in production.
            </p>
            <SimpleActionButton
              label="Start production"
              action={() => startProductionAction(id)}
            />
          </div>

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
        </>
      ) : null}

      {campaign.status === 'artist_confirmed' || campaign.status === 'in_production' ? (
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
      ) : null}

      {canCrm ? (
        <div className={styles.panel}>
          <h2 className={styles.panelTitle}>Void campaign</h2>
          <p className={styles.hint}>
            Immediately void and settle/cancel boosts. Use when the commission cannot
            proceed.
          </p>
          <SimpleActionButton
            label="Void campaign"
            action={() => voidCampaignAction(id)}
            variant="danger"
          />
        </div>
      ) : null}
    </section>
  );
}
