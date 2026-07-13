import Link from 'next/link';
import {
  fetchAdminCampaigns,
  fetchContestedClaims,
  fetchPartners,
} from '@/src/lib/admin-data';
import shellStyles from '@/src/components/admin-shell.module.css';
import styles from '@/src/components/admin-pages.module.css';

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

  return (
    <section>
      <div className={styles.pageHeader}>
        <div>
          <h1 className={shellStyles.pageTitle}>Dashboard</h1>
          <p className={styles.pageLead}>Curator overview and quick links.</p>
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

      <div className={styles.panel}>
        <h2 className={styles.panelTitle}>Quick actions</h2>
        <div className={styles.buttonRow}>
          <Link href="/commission/new" className={styles.button}>
            Open new campaign
          </Link>
          <Link href="/charts" className={styles.buttonSecondary}>
            Freeze a chart
          </Link>
        </div>
      </div>
    </section>
  );
}
