import type { Metadata } from 'next';
import { LegalDocument } from '@/src/components/LegalDocument';
import { LEGAL_LAST_UPDATED, PRIVACY_SECTIONS } from '@/src/content/legal';

export const metadata: Metadata = {
  title: 'Privacy Policy · Wave',
  description: 'How Wave collects, uses, and protects your information.',
};

export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Privacy Policy"
      summary="What we collect when you listen, create, upload, vote, boost, and claim tracks on Wave — and the choices you have."
      lastUpdated={LEGAL_LAST_UPDATED}
      sections={PRIVACY_SECTIONS}
    />
  );
}
