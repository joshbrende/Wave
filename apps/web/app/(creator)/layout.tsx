import { CreatorShell } from '@/src/components/CreatorShell';

export default function CreatorLayout({ children }: { children: React.ReactNode }) {
  return <CreatorShell>{children}</CreatorShell>;
}
