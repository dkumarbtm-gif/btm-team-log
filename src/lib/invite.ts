/** A ready-to-send invite that opens in the admin's own mail app. Nothing is sent by the app. */
export function inviteMailto(p: { email: string; name: string }, appUrl: string, fromName: string): string {
  const first = p.name.trim().split(/\s+/)[0] || 'there';
  const subject = "You're invited to BTM Team Log";
  const body = [
    `Hi ${first},`,
    '',
    "I've added you to BTM Team Log, where the team writes down each day, in a line or two, what we're working on for BTM.",
    '',
    `Open it here: ${appUrl}`,
    '',
    'Choose "Sign in with Microsoft" and use your BTM email. There is no new password to remember.',
    '',
    'Thanks,',
    fromName,
  ].join('\n');
  return `mailto:${p.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
