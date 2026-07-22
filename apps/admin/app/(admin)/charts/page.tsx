import { freezeChartAction, recomputeChartAction } from '@/src/lib/actions';
import { ActionForm } from '@/src/components/FormFeedback';
import shellStyles from '@/src/components/admin-shell.module.css';
import styles from '@/src/components/admin-pages.module.css';

export default function ChartsPage() {
  return (
    <section>
      <div className={styles.pageHeader}>
        <div>
          <h1 className={shellStyles.pageTitle}>Charts</h1>
          <p className={styles.pageLead}>
            Recompute from plays, saves, and ratings — or freeze before publishing.
          </p>
        </div>
      </div>

      <div className={styles.panel}>
        <h2 className={styles.panelTitle}>Recompute chart</h2>
        <ActionForm action={recomputeChartAction}>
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
            Pulls counted plays, window saves, and average ratings into a new snapshot. Top
            published track can become commission-eligible.
          </p>
          <div className={styles.buttonRow}>
            <button type="submit" className={styles.button}>
              Recompute now
            </button>
          </div>
        </ActionForm>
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
            Freezing locks recompute (workers and this button skip while frozen). Use before
            public announcement windows.
          </p>
          <div className={styles.buttonRow}>
            <button type="submit" className={styles.buttonSecondary}>
              Freeze chart
            </button>
          </div>
        </ActionForm>
      </div>
    </section>
  );
}
