import Link from 'next/link';
import { fetchAdminCampaigns } from '@/src/lib/admin-data';
import { StatusPill } from '@/src/components/StatusPill';
import shellStyles from '@/src/components/admin-shell.module.css';
import styles from '@/src/components/admin-pages.module.css';

function formatDate(value: string | null) {
  if (!value) {
    return '—';
  }

  return new Date(value).toLocaleString();
}

export default async function CommissionPage() {
  const campaigns = await fetchAdminCampaigns();

  return (
    <section>
      <div className={styles.pageHeader}>
        <div>
          <h1 className={shellStyles.pageTitle}>Commission</h1>
          <p className={styles.pageLead}>Manage voting campaigns and releases.</p>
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
              <th>Updated</th>
            </tr>
          </thead>
          <tbody>
            {campaigns.length === 0 ? (
              <tr>
                <td colSpan={5} className={styles.empty}>
                  No campaigns yet. Open one to start listener voting.
                </td>
              </tr>
            ) : (
              campaigns.map((campaign) => (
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
                  <td>{formatDate(campaign.updatedAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
