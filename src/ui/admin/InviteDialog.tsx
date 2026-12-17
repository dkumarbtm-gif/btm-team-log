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

/** Shows the exact branded invite; it goes only when the admin clicks "Send from my Outlook". */
export function InviteDialog({ person, onClose }: { person: Person; onClose: () => void }) {
  const store = useStore();
  const { me } = useSession();
  const appUrl = useAppUrl();
  const box = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  busyRef.current = busy;
  const [error, setError] = useState('');
  const [logo, setLogo] = useState('');
  const local = store.mode === 'demo';
  const email = inviteEmail({ to: person, appUrl, sender: { name: me.name, title: me.title, email: me.email, hasPhoto: !!me.photo } });
  const preview = email.html
    // The preview frame is sandboxed, so its pictures are embedded rather than fetched.
    .replace(/cid:btm-logo/g, logo || `${window.location.origin}${base}brand/btm-logo-ink.png`)
    .replace(/cid:btm-sig-photo/g, me.photo ?? '');

  useEffect(() => {
    fileBase64(`${base}brand/btm-logo-ink.png`).then((b) => setLogo(`data:image/png;base64,${b}`)).catch(() => {});
  }, []);

  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busyRef.current) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      // Built from what's already loaded, so the Microsoft window opens straight from the click
      // (browsers block pop-ups opened after a wait).
      const inline: InlineFile[] = [{ cid: 'btm-logo', name: 'btm-logo.png', type: 'image/png', base64: logo.split(',')[1] }];
      if (me.photo) inline.push({ cid: 'btm-sig-photo', name: 'photo.jpg', type: 'image/jpeg', base64: me.photo.split(',')[1] });
      await store.sendInvite(person, { subject: email.subject, html: email.html, inline });
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="dialog-backdrop" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div class="dialog card" role="dialog" aria-modal="true" aria-label={`Invite ${person.name}`} tabIndex={-1} ref={box}>
        <div class="dialog-head">
          <div>
            <h2 class="person-name" style={{ fontSize: '16px' }}>Invite {person.name}</h2>
            <p class="muted small" style={{ margin: '4px 0 0' }}>To <span>{person.email}</span></p>
            <p class="small" style={{ margin: '2px 0 0' }}>Subject: <span>{email.subject}</span></p>
          </div>
          <button class="btn btn-small" onClick={onClose} disabled={busy}>Cancel</button>
        </div>
        <iframe class="email-preview" title="Email preview" srcDoc={preview} sandbox="" />
        {local && <p class="muted small" style={{ margin: 0 }}>{MSG.localNoSend}</p>}
        {error && <p class="form-error" role="alert">{error}</p>}
        <div class="dialog-actions">
          <a class="small" href={inviteMailto(person, appUrl, me.name)} onClick={() => { void store.markInvited(person.email); }}>Open a plain email instead</a>
          <button class="btn btn-primary" onClick={send} disabled={local || busy || !logo}>{busy ? 'Sending…' : 'Send from my Outlook'}</button>
        </div>
        <p class="muted small" style={{ margin: 0 }}>It goes from your own mailbox, with a copy in Sent. Nothing is sent until you click.</p>
      </div>
    </div>
  );
}
