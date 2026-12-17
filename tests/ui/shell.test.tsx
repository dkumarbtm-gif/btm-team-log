// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { configState, type AppConfig } from '../../src/config';
import { href, parseRoute } from '../../src/ui/route';
import { SignIn, signInErrorMessage } from '../../src/ui/Gate';
import { OWNER } from '../../src/lib/access';
import { MEMBER, renderApp } from './helpers';

afterEach(cleanup);

const emptyCfg: AppConfig = { supabaseUrl: '', supabaseKey: '', appUrl: '' };
const fullCfg: AppConfig = { supabaseUrl: 'https://abc.supabase.co', supabaseKey: 'sb_publishable_x', appUrl: 'u' };

describe('routes', () => {
  it('reads and writes hash routes', () => {
    expect(parseRoute('')).toEqual({ name: 'today' });
    expect(parseRoute('#/nonsense')).toEqual({ name: 'today' });
    expect(parseRoute('#/person/arun%40btm-financial.com')).toEqual({ name: 'person', email: 'arun@btm-financial.com' });
    expect(href({ name: 'team-week' })).toBe('#/team-week');
    expect(href({ name: 'person', email: 'arun@btm-financial.com' })).toBe('#/person/arun%40btm-financial.com');
    expect(parseRoute('#/today/2026-12-16')).toEqual({ name: 'today', day: '2026-12-16' });
    expect(parseRoute('#/today/not-a-day')).toEqual({ name: 'today' });
    expect(href({ name: 'today', day: '2026-12-16' })).toBe('#/today/2026-12-16');
    expect(href({ name: 'today' })).toBe('#/today');
  });
});

describe('config', () => {
  it('runs the demo only on this Mac, and says "not set up" elsewhere', () => {
    expect(configState(emptyCfg, 'localhost')).toBe('demo');
    expect(configState(emptyCfg, '127.0.0.1')).toBe('demo');
    expect(configState(emptyCfg, 'dkumarbtm-gif.github.io')).toBe('not-set-up');
    expect(configState({ ...fullCfg, supabaseKey: ' ' }, 'dkumarbtm-gif.github.io')).toBe('not-set-up');
    expect(configState({ ...fullCfg, supabaseUrl: '' }, 'dkumarbtm-gif.github.io')).toBe('not-set-up');
    expect(configState({ appUrl: 'u' } as AppConfig, 'dkumarbtm-gif.github.io')).toBe('not-set-up');
    expect(configState(fullCfg, 'dkumarbtm-gif.github.io')).toBe('ready');
  });
});

describe('sign-in messages', () => {
  it('explains a cancelled sign-in, a lost connection, and anything else', () => {
    expect(signInErrorMessage('access_denied')).toBe('Microsoft didn’t finish signing you in. Try again, and if it keeps happening, ask Deepak.');
    expect(signInErrorMessage('network')).toBe('Couldn’t reach the sign-in service. Check your internet connection and try again.');
    expect(signInErrorMessage('server_error')).toBe('Sign-in didn’t work. Try again, and if it keeps failing, ask Deepak.');
  });

  it('shows the reason when Microsoft sends someone back without signing them in', async () => {
    render(<SignIn onSignIn={async () => {}} error="access_denied" />);
    expect((await screen.findByRole('alert')).textContent).toContain('Microsoft didn’t finish signing you in.');
  });
});

describe('the app frame', () => {
  it('shows members only their own pages', () => {
    renderApp(MEMBER);
    expect(screen.getByRole('link', { name: 'My day' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'My week' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Team today' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'People' })).toBeNull();
  });

  it('shows the owner the team and admin pages', () => {
    renderApp(OWNER);
    expect(screen.getByRole('link', { name: 'Team today' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Team week' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Overdue' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'People' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'My projects' })).toBeTruthy();
  });

  it('gives everyone their own My projects page', () => {
    renderApp(MEMBER, '#/projects');
    expect(screen.getByRole('heading', { name: 'My projects' })).toBeTruthy();
    const names = [...document.querySelectorAll('.table strong')].map((s) => s.textContent);
    expect(names).toContain('BTM Website');
    expect(new Set(names).size).toBe(names.length); // only her own copy of each
  });

  it('says so plainly when someone is switched off, with a way to sign out', () => {
    renderApp('off@btm-financial.com');
    expect(screen.getByText('Your access is switched off. Ask Deepak if that’s a mistake.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });

  it('offers Microsoft sign-in after signing out', async () => {
    renderApp(MEMBER);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('button', { name: 'Sign in with Microsoft' })).toBeTruthy();
  });

  it('marks the demo clearly', () => {
    renderApp(MEMBER);
    expect(screen.getByText('On this Mac only: not connected to the live database')).toBeTruthy();
  });
});
