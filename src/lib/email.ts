// The branded invite email, in the BTM Growth Desk / Sales Desk email style: table layout with inline
// styles so it renders in Outlook (desktop, web, mobile), Gmail and Apple Mail. Pictures are inline
// attachments: cid:btm-ribbons (the green ribbon band, after Deepak's reference
// design-reference/deepak-ref-green-ribbons.webp), cid:btm-logo (the BTM Financial logo) and
// cid:btm-sig-photo (the sender's photo).

const C = {
  ink: '#16300D', ink2: '#1F3D14', text: '#2F3A2A', muted: '#66705C', line: '#E3DCC4',
  paper: '#F6F2E4', card: '#FFFFFF', green: '#2E6B12', greenDark: '#1E5A0E', cream: '#F5F1E2',
};
const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif";

export const SIGNATURE = {
  company: 'BTM Financial &middot; BTM Outsourcing',
  web: 'btm-financial.com',
  address: '4 Canterbury Road, Denville, NJ 07834',
};

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const firstName = (name: string, email: string) => esc(name.trim().split(/\s+/)[0] || email.split('@')[0] || 'there');
const p = (html: string, extra = '') => `<p style="margin:0 0 16px;font-family:${SANS};font-size:15px;line-height:24px;color:${C.text};${extra}">${html}</p>`;
const small = (html: string) => `<p style="margin:0 0 10px;font-family:${SANS};font-size:12.5px;line-height:19px;color:${C.muted}">${html}</p>`;

function button(label: string, url: string): string {
  return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;margin:6px 0 4px">
  <tr><td align="center" bgcolor="${C.green}" style="border-radius:8px;background:${C.green}">
    <!--[if mso]>
    <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${esc(url)}" style="height:46px;v-text-anchor:middle;width:260px;" arcsize="18%" stroke="f" fillcolor="${C.green}">
      <w:anchorlock/><center style="color:#ffffff;font-family:Segoe UI,Arial,sans-serif;font-size:15px;font-weight:bold;">${esc(label)}</center>
    </v:roundrect>
    <![endif]-->
    <!--[if !mso]><!-- -->
    <a href="${esc(url)}" style="display:inline-block;padding:14px 30px;font-family:${SANS};font-size:15px;line-height:18px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;letter-spacing:.2px">${esc(label)} &rarr;</a>
    <!--<![endif]-->
  </td></tr>
</table>`;
}

function steps(items: string[]): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 20px">${items.map((t, i) => `
  <tr><td valign="top" style="padding:0 12px 10px 0;width:26px">
    <div style="width:24px;height:24px;line-height:24px;border-radius:12px;background:${C.ink};color:#fff;text-align:center;font-family:${SANS};font-size:12px;font-weight:700">${i + 1}</div>
  </td><td valign="top" style="padding:2px 0 10px;font-family:${SANS};font-size:14px;line-height:21px;color:${C.text}">${t}</td></tr>`).join('')}
</table>`;
}

export type Sender = { name: string; title: string | null; email: string; hasPhoto: boolean };

/** The sender block from the Sales Desk emails: photo, name, title, company, email, web, address. */
function signature(s: Sender): string {
  return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin-top:8px">
  <tr>
    ${s.hasPhoto ? `<td valign="top" style="padding:0 18px 0 0;width:76px">
      <img src="cid:btm-sig-photo" width="76" height="76" alt="${esc(s.name)}" style="display:block;width:76px;height:76px;border:0;border-radius:38px">
    </td>` : ''}
    <td valign="top" style="border-left:2px solid ${C.green};padding:2px 0 2px 18px">
      <div style="font-family:${SERIF};font-size:19px;line-height:24px;color:${C.ink};font-weight:bold">${esc(s.name)}</div>
      ${s.title ? `<div style="font-family:${SANS};font-size:13px;line-height:20px;color:${C.green};font-weight:600;letter-spacing:.2px">${esc(s.title)}</div>` : ''}
      <div style="font-family:${SANS};font-size:13px;line-height:20px;color:${C.text}">${SIGNATURE.company}</div>
      <div style="font-family:${SANS};font-size:12px;line-height:20px;color:${C.muted};padding-top:6px">
        <a href="mailto:${esc(s.email)}" style="color:${C.ink2};text-decoration:none">${esc(s.email)}</a>
        &nbsp;<span style="color:${C.line}">|</span>&nbsp;
        <a href="https://www.${SIGNATURE.web}" style="color:${C.ink2};text-decoration:none">${SIGNATURE.web}</a>
      </div>
      <div style="font-family:${SANS};font-size:12px;line-height:18px;color:${C.muted}">${SIGNATURE.address}</div>
    </td>
  </tr>
</table>`;
}

/** The invite: subject, HTML (with cid: pictures) and a plain-text version. */
export function inviteEmail(d: { to: { name: string; email: string }; appUrl: string; sender: Sender }): { subject: string; html: string; text: string } {
  const subject = "You're invited to BTM Team Log";
  const first = firstName(d.to.name, d.to.email);
  const url = d.appUrl;
  const body = `
${p(`Hi ${first},`)}
${p(`I've added you to <b style="color:${C.ink}">BTM Team Log</b>, where the BTM team writes down each day, in a line or two, what we're working on. It takes a minute a day, and it lets us all see where things stand without chasing anyone.`)}
${button('Sign in to BTM Team Log', url)}
<div style="height:14px;line-height:14px;font-size:14px">&nbsp;</div>
${steps([
    `Open <a href="${esc(url)}" style="color:${C.green};text-decoration:none">${esc(url.replace(/^https?:\/\//, ''))}</a>.`,
    'Choose <b>Sign in with Microsoft</b> and use your btm-financial.com account. There is no new password.',
    'Add a line about what you’re working on. BTM work only, not the details.',
  ])}
${small(`Your log is visible to you, your team leader, Directors and admins. If you weren't expecting this email, reply and let me know.`)}`;

  const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${esc(subject)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
  body{margin:0;padding:0;background:${C.paper}}
  a{color:${C.green}}
  @media (max-width:620px){ .wrap{width:100%!important} .pad{padding-left:24px!important;padding-right:24px!important} .h1{font-size:24px!important;line-height:31px!important} }
</style>
</head>
<body style="margin:0;padding:0;background:${C.paper}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${C.paper}">Your invitation to the BTM team's daily log.&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.paper}" style="border-collapse:collapse;background:${C.paper}">
<tr><td align="center" style="padding:32px 12px 40px">
  <table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;width:600px;max-width:600px">
    <tr><td bgcolor="${C.cream}" style="background:${C.cream};line-height:0;font-size:0;border-radius:14px 14px 0 0;border:1px solid ${C.line};border-bottom:0"><img src="cid:btm-ribbons" width="600" height="120" alt="" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;border-radius:14px 14px 0 0"></td></tr>
    <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:22px 40px 18px;border-left:1px solid ${C.line};border-right:1px solid ${C.line}" class="pad">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse"><tr>
        <td valign="middle" style="width:140px">
          <img src="cid:btm-logo" width="132" height="54" alt="BTM Financial: Innovation at work" style="display:block;width:132px;height:54px;border:0;outline:none;text-decoration:none">
        </td>
        <td valign="middle" align="right">
          <div style="font-family:${SERIF};font-size:18px;line-height:22px;color:${C.ink}">Team Log</div>
          <div style="font-family:${SANS};font-size:10.5px;line-height:16px;letter-spacing:1.6px;text-transform:uppercase;color:${C.muted};padding-top:3px">The BTM team's day</div>
        </td>
      </tr></table>
    </td></tr>
    <tr><td style="padding:0 40px;background:#ffffff;border-left:1px solid ${C.line};border-right:1px solid ${C.line}" class="pad" bgcolor="#ffffff"><div style="height:2px;line-height:2px;font-size:2px;background:${C.green}">&nbsp;</div></td></tr>
    <tr><td bgcolor="${C.card}" style="background:${C.card};padding:40px 40px 12px;border-left:1px solid ${C.line};border-right:1px solid ${C.line}" class="pad">
      <div style="font-family:${SANS};font-size:11px;letter-spacing:2.2px;text-transform:uppercase;color:${C.green};font-weight:700;padding-bottom:12px">You're invited</div>
      <h1 class="h1" style="margin:0 0 20px;font-family:${SERIF};font-size:28px;line-height:36px;color:${C.ink};font-weight:normal">Welcome to BTM Team Log, ${first}</h1>
      ${body}
    </td></tr>
    <tr><td bgcolor="${C.card}" style="background:${C.card};padding:8px 40px 36px;border-left:1px solid ${C.line};border-right:1px solid ${C.line};border-bottom:1px solid ${C.line};border-radius:0 0 14px 14px" class="pad">
      <div style="height:1px;line-height:1px;font-size:1px;background:${C.line};margin:6px 0 22px">&nbsp;</div>
      ${p('Warm regards,', 'margin-bottom:12px')}
      ${signature(d.sender)}
    </td></tr>
    <tr><td align="center" style="padding:22px 30px 0;font-family:${SANS};font-size:11.5px;line-height:18px;color:${C.muted}">
      Sent from <a href="${esc(url)}" style="color:${C.muted};text-decoration:underline">BTM Team Log</a> to ${esc(d.to.email)}. For BTM colleagues only.<br>
      BTM Financial &middot; ${SIGNATURE.address} &middot; Gurgaon, India
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    `Hi ${d.to.name.trim().split(/\s+/)[0] || 'there'},`,
    '',
    "I've added you to BTM Team Log, where the BTM team writes down each day what we're working on.",
    '',
    `Open it here: ${url}`,
    'Choose "Sign in with Microsoft" and use your btm-financial.com account. There is no new password.',
    '',
    'Warm regards,',
    d.sender.name,
    ...(d.sender.title ? [d.sender.title] : []),
    'BTM Financial · BTM Outsourcing',
  ].join('\n');

  return { subject, html, text };
}
