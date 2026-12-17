// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/preact';
import { configState, type AppConfig } from '../../src/config';
import { href, parseRoute } from '../../src/ui/route';
import { signInErrorMessage } from '../../src/ui/Gate';
import { OWNER } from '../../src/lib/access';
import { MEMBER, renderApp } from './helpers';

afterEach(cleanup);

const emptyCfg: AppConfig = { firebase: { apiKey: '', authDomain: '', projectId: '', appId: '' }, tenantId: '', appUrl: '' };
const fullCfg: AppConfig = { firebase: { apiKey: 'k', authDomain: 'x.firebaseapp.com', projectId: 'x', appId: 'a' }, tenantId: 't', appUrl: 'u' };

describe('routes', () => {
  it('reads and writes hash routes', () => {
    expect(parseRoute('')).toEqual({ name: 'today' });
    expect(parseRoute('#/nonsense')).toEqual({ name: 'today' });
    expect(parseRoute('#/person/arun%40btm-financial.com')).toEqual({ name: 'person', email: 'arun@btm-financial.com' });
    expect(href({ name: 'team-week' })).toBe('#/team-week');
    expect(href({ name: 'person', email: 'arun@btm-financial.com' })).toBe('#/person/arun%40btm-financial.com');
  });
});

describe('config', () => {
  it('runs the demo only on this Mac, and says "not set up" elsewhere', () => {
    expect(configState(emptyCfg, 'localhost')).toBe('demo');
    expect(configState(emptyCfg, '127.0.0.1')).toBe('demo');
    expect(configState(emptyCfg, 'dkumarbtm-gif.github.io')).toBe('not-set-up');
    expect(configState({ ...fullCfg, tenantId: '' }, 'dkumarbtm-gif.github.io')).toBe('not-set-up');
    expect(configState(fullCfg, 'dkumarbtm-gif.github.io')).toBe('ready');
  });
});

describe('sign-in messages', () => {
  it('explains a blocked or closed popup', () => {
    expect(signInErrorMessage('auth/popup-blocked')).toBe('Your browser blocked the sign-in window. Allow pop-ups for this site, then try again.');
    expect(signInErrorMessage('auth/popup-closed-by-user')).toBe('The sign-in window was closed before you finished. Try again.');
    expect(signInErrorMessage('auth/something-else')).toBe('Sign-in didn’t work. Try again, and if it keeps failing, ask Deepak.');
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
    expect(screen.getByRole('link', { name: 'Projects' })).toBeTruthy();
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
