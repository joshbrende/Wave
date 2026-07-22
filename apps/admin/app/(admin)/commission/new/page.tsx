import Link from 'next/link';
import { createCampaignAction } from '@/src/lib/actions';
import { ActionForm } from '@/src/components/FormFeedback';
import shellStyles from '@/src/components/admin-shell.module.css';
import styles from '@/src/components/admin-pages.module.css';

export default function NewCommissionPage() {
  return (
    <section>
      <div className={styles.pageHeader}>
        <div>
          <h1 className={shellStyles.pageTitle}>New campaign</h1>
          <p className={styles.pageLead}>Open voting on a 3–5 artist shortlist.</p>
        </div>
        <Link href="/commission" className={styles.buttonSecondary}>
          Back to list
        </Link>
      </div>

      <ActionForm action={createCampaignAction} className={styles.form}>
        <label className={styles.field}>
          <span className={styles.label}>Track ID</span>
          <input className={styles.input} name="trackId" required />
        </label>

        {[0, 1, 2, 3, 4].map((index) => (
          <div key={index} className={styles.field}>
            <span className={styles.label}>
              Shortlist artist {index + 1}
              {index < 3 ? ' (required)' : ' (optional)'}
            </span>
            <input
              className={styles.input}
              name={`shortlist${index}`}
              required={index < 3}
            />
            <label className={styles.checkRow}>
              <input type="checkbox" name={`preCommitted${index}`} />
              <span>Pre-committed (agreed if they win)</span>
            </label>
          </div>
        ))}

        <label className={styles.field}>
          <span className={styles.label}>Voting closes at (optional)</span>
          <input className={styles.input} name="votingClosesAt" type="datetime-local" />
        </label>

        <p className={styles.hint}>
          Published tracks are promoted to commission-eligible when a campaign opens. Mark
          top-tier artists as pre-committed when outreach already agreed.
        </p>

        <div className={styles.buttonRow}>
          <button type="submit" className={styles.button}>
            Create campaign
          </button>
        </div>
      </ActionForm>
    </section>
  );
}
