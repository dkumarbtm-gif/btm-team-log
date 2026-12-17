// Sending email through Microsoft Graph from the signed-in admin's own mailbox (delegated Mail.Send).
// No server is involved; nothing is ever sent without the admin clicking Send.

export type InlineFile = { cid: string; name: string; type: string; base64: string };
export type OutgoingMail = { to: { name: string; email: string }; subject: string; html: string; inline: InlineFile[] };

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** A failed send; `status` is Microsoft's HTTP status (0 when Microsoft couldn't be reached). */
export class MailError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
const UNSURE = 'so the email may not have been sent. Check your Sent folder before trying again.';

export async function sendMail(token: string, m: OutgoingMail, fetchFn: Fetch = fetch): Promise<void> {
  const body = {
    message: {
      subject: m.subject,
      body: { contentType: 'HTML', content: m.html },
      toRecipients: [{ emailAddress: { address: m.to.email, name: m.to.name } }],
      attachments: m.inline.map((f) => ({
        '@odata.type': '#microsoft.graph.fileAttachment', name: f.name, contentType: f.type, contentBytes: f.base64, contentId: f.cid, isInline: true,
      })),
    },
    saveToSentItems: true,
  };
  let res: Response;
  try {
    res = await fetchFn('https://graph.microsoft.com/v1.0/me/sendMail', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new MailError(`Couldn’t reach Microsoft, ${UNSURE}`, 0);
  }
  if (res.status === 202 || res.ok) return;
  if (res.status === 401 || res.status === 403) {
    throw new MailError('Microsoft didn’t allow BTM Team Log to send email for you. Nothing was sent. See “Sending invites” in the README.', res.status);
  }
  let said = `error ${res.status}`;
  try { said = (await res.json())?.error?.message || said; } catch { /* not JSON */ }
  if (res.status >= 500) throw new MailError(`Microsoft had a problem (${said}), ${UNSURE}`, res.status);
  throw new MailError(`The email couldn’t be sent (Microsoft said: ${said}). Nothing was sent.`, res.status);
}
