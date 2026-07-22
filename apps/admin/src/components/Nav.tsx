'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { UserButton } from '@clerk/nextjs';
import styles from './Nav.module.css';

const GROUPS = [
  {
    title: 'Overview',
    links: [{ href: '/dashboard', label: 'Dashboard' }],
  },
  {
    title: 'Music ops',
    links: [
      { href: '/charts', label: 'Charts' },
      { href: '/partners', label: 'Partners' },
    ],
  },
  {
    title: 'Commission',
    links: [
      { href: '/commission', label: 'Campaigns' },
      { href: '/commission/new', label: 'Open campaign' },
    ],
  },
  {
    title: 'Trust',
    links: [{ href: '/claims', label: 'Contested claims' }],
  },
];

export function Nav() {
  const pathname = usePathname();

  return (
    <aside className={styles.sidebar}>
      <div className={styles.brand}>
        <span className={styles.brandMark}>Wave</span>
        <span className={styles.brandSub}>Curator</span>
      </div>
      <nav className={styles.nav}>
        {GROUPS.map((group) => (
          <div key={group.title} className={styles.group}>
            <p className={styles.groupTitle}>{group.title}</p>
            {group.links.map((link) => {
              const active =
                link.href === '/dashboard'
                  ? pathname === '/dashboard'
                  : pathname === link.href ||
                    pathname.startsWith(`${link.href}/`);

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={active ? styles.linkActive : styles.link}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className={styles.footer}>
        <UserButton />
      </div>
    </aside>
  );
}
