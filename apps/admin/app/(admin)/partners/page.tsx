import { fetchPartners } from '@/src/lib/admin-data';
import shellStyles from '@/src/components/admin-shell.module.css';
import styles from '@/src/components/admin-pages.module.css';

export default async function PartnersPage() {
  const partners = await fetchPartners();

  return (
    <section>
      <div className={styles.pageHeader}>
        <div>
          <h1 className={shellStyles.pageTitle}>Partners</h1>
          <p className={styles.pageLead}>Partner ingest health and job volume.</p>
        </div>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Slug</th>
              <th>Ingest jobs</th>
            </tr>
          </thead>
          <tbody>
            {partners.length === 0 ? (
              <tr>
                <td colSpan={3} className={styles.empty}>
                  No partners registered yet.
                </td>
              </tr>
            ) : (
              partners.map((partner) => (
                <tr key={partner.id}>
                  <td>{partner.name}</td>
                  <td>{partner.slug}</td>
                  <td>{partner.ingestJobCount}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
