import { describe, expect, it } from 'vitest';
import { sendMail } from '../../src/store/graph';

const message = { to: { name: 'Arun', email: 'arun@btm-financial.com' }, subject: 'Hi', html: '<p>Hi</p>', inline: [{ cid: 'btm-logo', name: 'btm-logo.png', type: 'image/png', base64: 'AAAA' }] };

describe('sending through Microsoft Graph', () => {
  it('posts the message from the signed-in mailbox, with inline pictures, and keeps a copy in Sent', async () => {
    let call: { url: string; init: RequestInit } | undefined;
    await sendMail('token-123', message, async (url, init) => { call = { url: String(url), init: init! }; return new Response(null, { status: 202 }); });
    expect(call!.url).toBe('https://graph.microsoft.com/v1.0/me/sendMail');
    expect((call!.init.headers as Record<string, string>).Authorization).toBe('Bearer token-123');
    const body = JSON.parse(String(call!.init.body));
    expect(body.saveToSentItems).toBe(true);
    expect(body.message.body).toEqual({ contentType: 'HTML', content: '<p>Hi</p>' });
    expect(body.message.toRecipients).toEqual([{ emailAddress: { address: 'arun@btm-financial.com', name: 'Arun' } }]);
    expect(body.message.attachments[0]).toEqual({ '@odata.type': '#microsoft.graph.fileAttachment', name: 'btm-logo.png', contentType: 'image/png', contentBytes: 'AAAA', contentId: 'btm-logo', isInline: true });
  });
  it('explains a missing permission', async () => {
    await expect(sendMail('t', message, async () => new Response('{}', { status: 403 }))).rejects.toThrow('Microsoft didn’t allow BTM Team Log to send email for you. Nothing was sent. See “Sending invites” in the README.');
  });
  it('explains any other failure, and says nothing was sent', async () => {
    await expect(sendMail('t', message, async () => new Response('{"error":{"message":"Bad recipient"}}', { status: 400 }))).rejects.toThrow('The email couldn’t be sent (Microsoft said: Bad recipient). Nothing was sent.');
  });
  it('says when it can\'t be sure whether the email went', async () => {
    await expect(sendMail('t', message, async () => new Response('{"error":{"message":"Busy"}}', { status: 503 }))).rejects.toThrow('Microsoft had a problem (Busy), so the email may not have been sent. Check your Sent folder before trying again.');
    await expect(sendMail('t', message, async () => { throw new TypeError('Failed to fetch'); })).rejects.toThrow('Couldn’t reach Microsoft, so the email may not have been sent. Check your Sent folder before trying again.');
  });
  it('marks a refusal so the sign-in can be asked for again', async () => {
    const e = await sendMail('t', message, async () => new Response('{}', { status: 401 })).catch((x) => x);
    expect(e.status).toBe(401);
  });
});
