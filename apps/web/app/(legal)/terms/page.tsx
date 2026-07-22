import type { Metadata } from 'next';
import { LegalDocument } from '@/src/components/LegalDocument';
import { LEGAL_LAST_UPDATED, TERMS_SECTIONS } from '@/src/content/legal';

export const metadata: Metadata = {
  title: 'Terms of Service · Wave',
  description: 'Terms governing use of Wave listener, creator studio, and commission features.',
};

export default function TermsPage() {
  return (
    <LegalDocument
      title="Terms of Service"
      summary="Rules for using Wave as a listener, creator, or subscriber — including AI music, uploads, claims, commissions, and payouts."
      lastUpdated={LEGAL_LAST_UPDATED}
      sections={TERMS_SECTIONS}
    />
  );
}
