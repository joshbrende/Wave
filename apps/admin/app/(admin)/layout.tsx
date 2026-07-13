import { requireAdminUser } from '@/src/lib/auth';
import { Nav } from '@/src/components/Nav';
import styles from '@/src/components/admin-shell.module.css';

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const me = await requireAdminUser();

  if (!me) {
    return (
      <div className={styles.forbidden}>
        <div>
          <h1>Forbidden</h1>
          <p>
            Your account does not have the ADMIN role required to access the
            Wavelength curator portal.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.shell}>
      <Nav />
      <main className={styles.main}>{children}</main>
    </div>
  );
}
