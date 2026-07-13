import Link from 'next/link';
import { UserButton } from '@clerk/nextjs';
import styles from './Nav.module.css';

const links = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/commission', label: 'Commission' },
  { href: '/charts', label: 'Charts' },
  { href: '/claims', label: 'Claims' },
  { href: '/partners', label: 'Partners' },
];

export function Nav() {
  return (
    <header className={styles.header}>
      <div className={styles.brand}>
        <span className={styles.brandMark}>Wavelength</span>
        <span className={styles.brandSub}>Admin</span>
      </div>
      <nav className={styles.nav}>
        {links.map((link) => (
          <Link key={link.href} href={link.href} className={styles.link}>
            {link.label}
          </Link>
        ))}
      </nav>
      <UserButton />
    </header>
  );
}
