import { SignUp } from '@clerk/nextjs';
import { AuthChrome } from '@/src/components/AuthChrome';
import { LegalConsent } from '@/src/components/LegalConsent';
import { waveClerkAppearance } from '@/src/lib/clerk-appearance';

export default function SignUpPage() {
  return (
    <AuthChrome mode="sign-up">
      <SignUp
        appearance={waveClerkAppearance}
        routing="path"
        path="/sign-up"
        signInUrl="/sign-in"
        forceRedirectUrl="/profile?welcome=1"
      />
      <LegalConsent mode="sign-up" />
    </AuthChrome>
  );
}
