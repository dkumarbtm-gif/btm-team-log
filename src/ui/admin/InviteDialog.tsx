import { useEffect, useRef, useState } from 'preact/hooks';
import { inviteEmail } from '../../lib/email';
import { inviteMailto } from '../../lib/invite';
import type { InlineFile } from '../../store/graph';
import type { Person } from '../../store/types';
import { MSG } from '../../store/checks';
import { useAppUrl, useSession, useStore } from '../context';

const base = import.meta.env.BASE_URL;

async function fileBase64(url: string): Promise<string> {
  const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/**
 * Shows the exact branded invite. With a person it can be sent to them (only on "Send from my Outlook");
 * without one it's a preview addressed to you. Either way "Send a test to me" sends it to your own inbox.
 */
export function InviteDialog({ person, onClose }: { person: Person | null; onClose: () => void }) {
  const store = useStore();
  const { me } = useSession();
  const appUrl = useAppUrl();
  const box = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  busyRef.current = busy;
  const [error, setError] = useState('');
  const [logo, setLogo] = useState('');
  const [ribbons, setRibbons] = useState('');
  const [sent, setSent] = useState('');
  const to = person ?? me;
  const local = store.mode === 'demo';
  const email = inviteEmail({ to, appUrl, sender: { name: me.name, title: me.title, email: me.email, hasPhoto: !!me.photo } });
  const preview = email.html
    // The preview frame is sandboxed, so its pictures are embedded rather than fetched.
    .replace(/cid:btm-ribbons/g, ribbons || `${window.location.origin}${base}brand/email-ribbons.png`)
    .replace(/cid:btm-logo/g, logo || `${window.location.origin}${base}brand/btm-logo-ink.png`)
    .replace(/cid:btm-sig-photo/g, me.photo ?? '');

  useEffect(() => {
    fileBase64(`${base}brand/btm-logo-ink.png`).then((b) => setLogo(`data:image/png;base64,${b}`)).catch(() => {});
    fileBase64(`${base}brand/email-ribbons.png`).then((b) => setRibbons(`data:image/png;base64,${b}`)).catch(() => {});
  }, []);

  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busyRef.current) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const inlineFiles = (): InlineFile[] => {
    const files: InlineFile[] = [{ cid: 'btm-logo', name: 'btm-logo.png', type: 'image/png', base64: logo.split(',')[1] }];
    if (ribbons) files.push({ cid: 'btm-ribbons', name: 'ribbons.png', type: 'image/png', base64: ribbons.split(',')[1] });
    if (me.photo) files.push({ cid: 'btm-sig-photo', name: 'photo.jpg', type: 'image/jpeg', base64: me.photo.split(',')[1] });
    return files;
  };
  const sendTest = async () => {
    setBusy(true);
    setError('');
    setSent('');
    try {
      await store.sendTestEmail({ subject: `[Test] ${email.subject}`, html: email.html, inline: inlineFiles() });
      setSent(`Test sent to ${me.email}. Check your inbox.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const send = async () => {
    if (!person) return;
    setBusy(true);
    setError('');
    try {
      // Built from what's already loaded, so the Microsoft window opens straight from the click
      // (browsers block pop-ups opened after a wait).
      await store.sendInvite(person, { subject: email.subject, html: email.html, inline: inlineFiles() });
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="dialog-backdrop" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div class="dialog card" role="dialog" aria-modal="true" aria-label={person ? `Invite ${person.name}` : 'Invite email preview'} tabIndex={-1} ref={box}>
        <div class="dialog-head">
          <div>
            <h2 class="person-name" style={{ fontSize: '16px' }}>{person ? `Invite ${person.name}` : 'Invite email preview'}</h2>
            <p class="muted small" style={{ margin: '4px 0 0' }}>{person ? <>To <span>{person.email}</span></> : 'Shown addressed to you; each person gets their own name.'}</p>
            <p class="small" style={{ margin: '2px 0 0' }}>Subject: <span>{email.subject}</span></p>
          </div>
          <button class="btn btn-small" onClick={onClose} disabled={busy}>Cancel</button>
        </div>
        <iframe class="email-preview" title="Email preview" srcDoc={preview} sandbox="" />
        {local && <p class="muted small" style={{ margin: 0 }}>{MSG.localNoSend}</p>}
        {error && <p class="form-error" role="alert">{error}</p>}
        {sent && <p class="small" role="status" style={{ margin: 0, color: '#15803d' }}>{sent}</p>}
        <div class="dialog-actions">
          {person
            ? <a class="small" href={inviteMailto(person, appUrl, me.name)} onClick={() => { void store.markInvited(person.email); }}>Open a plain email instead</a>
            : <span />}
          <div class="toolbar">
            <button class="btn" onClick={sendTest} disabled={local || busy || !logo}>Send a test to me</button>
            {person && <button class="btn btn-primary" onClick={send} disabled={local || busy || !logo}>{busy ? 'Sending…' : 'Send from my Outlook'}</button>}
          </div>
        </div>
        <p class="muted small" style={{ margin: 0 }}>It goes from your own mailbox, with a copy in Sent. Nothing is sent until you click. A test goes only to you, marked [Test].</p>
      </div>
    </div>
  );
}
