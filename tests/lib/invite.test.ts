import { describe, expect, it } from 'vitest';
import { inviteMailto } from '../../src/lib/invite';

describe('invite email', () => {
  const url = inviteMailto({ email: 'arun@btm-financial.com', name: 'Arun Mehta' }, 'https://dkumarbtm-gif.github.io/btm-team-log/', 'Deepak');
  it('is a mailto link to the person', () => {
    expect(url.startsWith('mailto:arun@btm-financial.com?subject=')).toBe(true);
  });
  it('greets them by first name and carries the link and how to sign in', () => {
    const text = decodeURIComponent(url);
    expect(text).toContain("You're invited to BTM Team Log");
    expect(text).toContain('Hi Arun,');
    expect(text).toContain('https://dkumarbtm-gif.github.io/btm-team-log/');
    expect(text).toContain('Sign in with Microsoft');
    expect(text).toContain('Deepak');
  });
});
