import { useState } from 'preact/hooks';
import type { AccessOutReason } from '../lib/access';
import { MicrosoftMark, SignInPage } from './SignInPage';

export function signInErrorMessage(code: string): string {
  switch (code) {
    case 'access_denied':
      return 'Microsoft didn’t finish signing you in. Try again, and if it keeps happening, ask Deepak.';
    case 'network':
      return 'Couldn’t reach the sign-in service. Check your internet connection and try again.';
    default:
      return 'Sign-in didn’t work. Try again, and if it keeps failing, ask Deepak.';
  }
}

const OUT: Record<AccessOutReason, string> = {
  'not-on-team': 'You’re not on the team yet. Ask Deepak to add you.',
  'switched-off': 'Your access is switched off. Ask Deepak if that’s a mistake.',
  'no-email': 'We couldn’t read your work email from Microsoft. Sign out and try again, or ask Deepak.',
  'wrong-domain': 'This app is for @btm-financial.com accounts only.',
  'wrong-provider': 'Please sign in with your BTM Microsoft account.',
};

/** `error` is the code Microsoft sent back when a sign-in didn't finish. */
export function SignIn({ onSignIn, error: returned }: { onSignIn: () => Promise<void>; error?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(returned ? signInErrorMessage(returned) : '');
  const go = async () => {
    setBusy(true);
    setError('');
    try {
      await onSignIn();
    } catch (e) {
      setError(signInErrorMessage((e as { code?: string }).code ?? ''));
    } finally {
      setBusy(false);
    }
  };
  return (
    <SignInPage>
      <button class="signin-cta" onClick={go} disabled={busy}>
        <MicrosoftMark />
        <span>{busy ? 'Signing in…' : error ? 'Try again' : 'Sign in with Microsoft'}</span>
      </button>
      <p class="signin-hint">Use your @btm-financial.com account</p>
      {error && <p class="form-error" role="alert">{error}</p>}
    </SignInPage>
  );
}

export function Out({ reason, email, onSignOut }: { reason: AccessOutReason; email: string | null; onSignOut: () => void }) {
  return (
    <SignInPage message={OUT[reason]}>
      <button class="signin-cta" onClick={onSignOut}>Sign out</button>
      {email && <p class="signin-hint">Signed in as {email}</p>}
    </SignInPage>
  );
}

export function NotSetUp() {
  return (
    <SignInPage>
      <button class="signin-cta" disabled>
        <MicrosoftMark />
        <span>Sign in with Microsoft</span>
      </button>
      <p class="signin-note">Sign-in switches on once BTM Team Log is connected to its database and BTM’s Microsoft 365. Deepak is setting this up; it takes a few minutes, once.</p>
    </SignInPage>
  );
}

export function Loading() {
  return <div class="gate"><p class="muted">Loading…</p></div>;
}
