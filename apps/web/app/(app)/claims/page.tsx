import { redirect } from 'next/navigation';

export default function LegacyClaimsRedirect() {
  redirect('/creator/claims');
}
