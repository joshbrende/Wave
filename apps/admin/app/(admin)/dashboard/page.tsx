import Link from 'next/link';
import {
  fetchAdminCampaigns,
  fetchContestedClaims,
  fetchPartners,
} from '@/src/lib/admin-data';
import { StatusPill } from '@/src/components/StatusPill';
import shellStyles from '@/src/components/admin-shell.module.css';
import styles from '@/src/components/admin-pages.module.css';

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString() : '—';
}

export default async function DashboardPage() {
  const [campaigns, contested, partners] = await Promise.all([
    fetchAdminCampaigns(),
    fetchContestedClaims(),
    fetchPartners(),
  ]);

  const openCampaigns = campaigns.filter((campaign) => campaign.status === 'voting_open');
  const awaitingRelease = campaigns.filter(
    (campaign) => campaign.status === 'artist_confirmed',
  );
  const activeCampaigns = campaigns.filter((campaign) =>
    ['voting_open', 'artist_confirmed', 'in_production'].includes(campaign.status),
  );

  return (
    <section>
      <div className={styles.pageHeader}>
        <div>
          <h1 className={shellStyles.pageTitle}>Dashboard</h1>
          <p className={styles.pageLead}>A live view of music operations.</p>
        </div>
      </div>

      <div className={styles.cardGrid}>
        <article className={styles.card}>
          <div className={styles.cardLabel}>Open campaigns</div>
          <p className={styles.cardValue}>{openCampaigns.length}</p>
          <Link href="/commission" className={styles.cardLink}>
            Manage commission →
          </Link>
        </article>

        <article className={styles.card}>
          <div className={styles.cardLabel}>Awaiting release</div>
          <p className={styles.cardValue}>{awaitingRelease.length}</p>
          <Link href="/commission" className={styles.cardLink}>
            Review confirmed winners →
          </Link>
        </article>

        <article className={styles.card}>
          <div className={styles.cardLabel}>Contested claims</div>
          <p className={styles.cardValue}>{contested.length}</p>
          <Link href="/claims" className={styles.cardLink}>
            View disputes →
          </Link>
        </article>

        <article className={styles.card}>
          <div className={styles.cardLabel}>Partners</div>
          <p className={styles.cardValue}>{partners.length}</p>
          <Link href="/partners" className={styles.cardLink}>
            Inspect ingest health →
          </Link>
        </article>
      </div>

      <div className={styles.dashboardGrid}>
        <div className={styles.dashboardPrimary}>
          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <div>
                <h2 className={styles.panelTitle}>Active campaigns</h2>
                <p className={styles.hint}>Voting, confirmed, and in-production releases.</p>
              </div>
              <Link href="/commission/new" className={styles.button}>
                New campaign
              </Link>
            </div>

            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Campaign</th>
                    <th>Track</th>
                    <th>Status</th>
                    <th>Closes</th>
                  </tr>
                </thead>
                <tbody>
                  {activeCampaigns.length === 0 ? (
                    <tr>
                      <td colSpan={4} className={styles.empty}>
                        No active campaigns. Open one when a track is ready for curation.
                      </td>
                    </tr>
                  ) : (
                    activeCampaigns.map((campaign) => (
                      <tr key={campaign.id}>
                        <td>
                          <Link href={`/commission/${campaign.id}`} className={styles.rowLink}>
                            {campaign.id.slice(0, 8)}…
                          </Link>
                        </td>
                        <td>{campaign.trackId}</td>
                        <td>
                          <StatusPill status={campaign.status} />
                        </td>
                        <td>{formatDate(campaign.votingClosesAt)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <div>
                <h2 className={styles.panelTitle}>Charts</h2>
                <p className={styles.hint}>
                  Recompute chart snapshots or freeze a chart before publishing.
                </p>
              </div>
              <Link href="/charts" className={styles.buttonSecondary}>
                Open chart controls
              </Link>
            </div>
          </section>
        </div>

        <aside className={styles.dashboardSidebar}>
          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>Partners</h2>
              <Link href="/partners" className={styles.textLink}>
                View all
              </Link>
            </div>
            {partners.length === 0 ? (
              <p className={styles.empty}>No partners registered yet.</p>
            ) : (
              <ul className={styles.compactList}>
                {partners.map((partner) => (
                  <li key={partner.id} className={styles.compactListItem}>
                    <div>
                      <strong>{partner.name}</strong>
                      <span>{partner.slug}</span>
                    </div>
                    <span>{partner.ingestJobCount} jobs</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>Contested claims</h2>
              <Link href="/claims" className={styles.textLink}>
                Review
              </Link>
            </div>
            {contested.length === 0 ? (
              <p className={styles.empty}>No contested tracks right now.</p>
            ) : (
              <ul className={styles.compactList}>
                {contested.map((track) => (
                  <li key={track.id} className={styles.compactListItem}>
                    <div>
                      <strong>{track.title}</strong>
                      <span>{track.claims.length} competing claims</span>
                    </div>
                    <StatusPill status={track.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </section>
  );
}
