import { useState } from 'preact/hooks';
import type { AccessOutReason } from '../lib/access';
import { MicrosoftMark, SignInPage } from './SignInPage';

export function signInErrorMessage(code: string): string {
  switch (code) {
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in window. Allow pop-ups for this site, then try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'The sign-in window was closed before you finished. Try again.';
    case 'auth/network-request-failed':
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

export function SignIn({ onSignIn }: { onSignIn: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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
      <p class="signin-note">Sign-in switches on once BTM Team Log is connected to Firebase and BTM’s Microsoft 365. Deepak is setting this up; it takes a few minutes, once.</p>
    </SignInPage>
  );
}

export function Loading() {
  return <div class="gate"><p class="muted">Loading…</p></div>;
}
