import { describe, expect, it } from 'vitest';
import { inviteEmail } from '../../src/lib/email';

const sender = { name: 'Deepak Kumar', title: 'AI Sales Executive', email: 'dkumar@btm-financial.com', hasPhoto: true };
const url = 'https://dkumarbtm-gif.github.io/btm-team-log/';

describe('the branded invite email', () => {
  const e = inviteEmail({ to: { name: 'Arun Mehta', email: 'arun@btm-financial.com' }, appUrl: url, sender });

  it('has a clear subject and greets the person by first name', () => {
    expect(e.subject).toBe("You're invited to BTM Team Log");
    expect(e.html).toContain('Hi Arun,');
  });
  it('links to the app with a button and says how to sign in', () => {
    expect(e.html).toContain(`href="${url}"`);
    expect(e.html).toContain('Sign in to BTM Team Log');
    expect(e.html).toContain('Sign in with Microsoft');
    expect(e.html).toContain('cid:btm-logo');
  });
  it('signs off with the Sales Desk signature', () => {
    for (const bit of ['Deepak Kumar', 'AI Sales Executive', 'BTM Financial &middot; BTM Outsourcing', 'dkumar@btm-financial.com', 'btm-financial.com', '4 Canterbury Road, Denville, NJ 07834', 'cid:btm-sig-photo']) {
      expect(e.html).toContain(bit);
    }
  });
  it('leaves out the photo when the sender has none, and escapes names', () => {
    const plain = inviteEmail({ to: { name: '<b>Asha</b>', email: 'asha@btm-financial.com' }, appUrl: url, sender: { ...sender, hasPhoto: false, title: null } });
    expect(plain.html).not.toContain('cid:btm-sig-photo');
    expect(plain.html).toContain('Hi &lt;b&gt;Asha&lt;/b&gt;,');
    expect(plain.html).not.toContain('<b>Asha</b>');
  });
  it('opens with the green ribbon band, an inline picture, on a cream page', () => {
    expect(e.html).toMatch(/<img src="cid:btm-ribbons" width="600" height="120" alt=""/);
    expect(e.html).toContain('background:#F6F2E4'); // cream page, also the colour shown when pictures are off
    expect(e.html).not.toContain('#0F2420;height:5px'); // the old dark top bar is gone
  });

  it('has a plain-text version too', () => {
    expect(e.text).toContain(url);
    expect(e.text).toContain('Hi Arun,');
  });
});
