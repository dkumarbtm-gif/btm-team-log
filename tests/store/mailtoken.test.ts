import { describe, expect, it } from 'vitest';
import { TokenCache } from '../../src/store/mailtoken';

describe('the send-mail permission', () => {
  it('is reused only for the same person, and asked for again after it is cleared', async () => {
    let asked = 0;
    const ask = async () => `token-${++asked}`;
    const t = new TokenCache(() => 1000);
    expect(await t.get('admin-a', ask)).toBe('token-1');
    expect(await t.get('admin-a', ask)).toBe('token-1');
    expect(await t.get('admin-b', ask)).toBe('token-2');
    t.clear();
    expect(await t.get('admin-b', ask)).toBe('token-3');
  });
  it('runs out after 50 minutes', async () => {
    let now = 0;
    let asked = 0;
    const t = new TokenCache(() => now);
    await t.get('a', async () => `token-${++asked}`);
    now = 51 * 60 * 1000;
    expect(await t.get('a', async () => `token-${++asked}`)).toBe('token-2');
  });
});
