import styles from './StatusPill.module.css';

const statusClass: Record<string, string> = {
  voting_open: styles.open,
  artist_confirmed: styles.confirmed,
  in_production: styles.confirmed,
  released: styles.released,
  voided: styles.voided,
  CONTESTED: styles.contested,
};

type StatusPillProps = {
  status: string;
};

export function StatusPill({ status }: StatusPillProps) {
  const className = statusClass[status] ?? styles.default;

  return (
    <span className={`${styles.pill} ${className}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}
