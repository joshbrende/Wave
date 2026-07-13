import { fetchContestedClaims } from '@/src/lib/admin-data';
import { StatusPill } from '@/src/components/StatusPill';
import shellStyles from '@/src/components/admin-shell.module.css';
import styles from '@/src/components/admin-pages.module.css';

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

export default async function ClaimsPage() {
  const tracks = await fetchContestedClaims();

  return (
    <section>
      <div className={styles.pageHeader}>
        <div>
          <h1 className={shellStyles.pageTitle}>Claims</h1>
          <p className={styles.pageLead}>Tracks with competing verified claims.</p>
        </div>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Track</th>
              <th>Status</th>
              <th>Updated</th>
              <th>Claims</th>
            </tr>
          </thead>
          <tbody>
            {tracks.length === 0 ? (
              <tr>
                <td colSpan={4} className={styles.empty}>
                  No contested tracks right now.
                </td>
              </tr>
            ) : (
              tracks.map((track) => (
                <tr key={track.id}>
                  <td>
                    <div>{track.title}</div>
                    <div className={styles.hint}>{track.id}</div>
                  </td>
                  <td>
                    <StatusPill status={track.status} />
                  </td>
                  <td>{formatDate(track.updatedAt)}</td>
                  <td>
                    <div className={styles.claimList}>
                      {track.claims.map((claim) => (
                        <div key={claim.id}>
                          {claim.user.displayName ?? claim.user.email ?? claim.userId} —{' '}
                          {claim.status} ({formatDate(claim.createdAt)})
                        </div>
                      ))}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
