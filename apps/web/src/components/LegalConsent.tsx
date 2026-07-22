import Link from 'next/link';

export function LegalConsent({ mode = 'sign-up' }: { mode?: 'sign-up' | 'sign-in' }) {
  return (
    <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">
      {mode === 'sign-up' ? (
        <>
          By creating an account, you agree to Wave&apos;s{' '}
          <Link href="/terms" className="font-medium text-primary underline-offset-4 hover:underline">
            Terms of Service
          </Link>{' '}
          and{' '}
          <Link href="/privacy" className="font-medium text-primary underline-offset-4 hover:underline">
            Privacy Policy
          </Link>
          .
        </>
      ) : (
        <>
          Sign in is subject to our{' '}
          <Link href="/terms" className="font-medium text-primary underline-offset-4 hover:underline">
            Terms
          </Link>{' '}
          and{' '}
          <Link href="/privacy" className="font-medium text-primary underline-offset-4 hover:underline">
            Privacy Policy
          </Link>
          .
        </>
      )}
    </p>
  );
}
