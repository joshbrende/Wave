import { freezeChartAction } from '@/src/lib/actions';
import { ActionForm } from '@/src/components/FormFeedback';
import shellStyles from '@/src/components/admin-shell.module.css';
import styles from '@/src/components/admin-pages.module.css';

export default function ChartsPage() {
  return (
    <section>
      <div className={styles.pageHeader}>
        <div>
          <h1 className={shellStyles.pageTitle}>Charts</h1>
          <p className={styles.pageLead}>Freeze chart snapshots before publishing updates.</p>
        </div>
      </div>

      <div className={styles.panel}>
        <h2 className={styles.panelTitle}>Freeze chart</h2>
        <ActionForm action={freezeChartAction}>
          <label className={styles.field}>
            <span className={styles.label}>Chart slug</span>
            <input
              className={styles.input}
              name="slug"
              defaultValue="global"
              placeholder="global"
              required
            />
          </label>
          <p className={styles.hint}>
            The seeded default chart slug is <strong>global</strong>. Freezing writes an audit
            log entry and locks the current snapshot.
          </p>
          <div className={styles.buttonRow}>
            <button type="submit" className={styles.button}>
              Freeze chart
            </button>
          </div>
        </ActionForm>
      </div>
    </section>
  );
}
