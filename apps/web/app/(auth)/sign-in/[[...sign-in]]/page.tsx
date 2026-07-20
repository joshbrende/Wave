import { SignIn } from '@clerk/nextjs';
import { AuthChrome } from '@/src/components/AuthChrome';
import { LegalConsent } from '@/src/components/LegalConsent';
import { waveClerkAppearance } from '@/src/lib/clerk-appearance';

export default function SignInPage() {
  return (
    <AuthChrome mode="sign-in">
      <SignIn
        appearance={waveClerkAppearance}
        routing="path"
        path="/sign-in"
        signUpUrl="/sign-up"
        forceRedirectUrl="/discover"
      />
      <LegalConsent mode="sign-in" />
    </AuthChrome>
  );
}
