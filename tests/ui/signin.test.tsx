// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, screen } from '@testing-library/preact';
import { render } from '@testing-library/preact';
import { introSeenKey } from '../../src/lib/intro-video';
import { NotSetUp } from '../../src/ui/Gate';
import { MEMBER, renderApp } from './helpers';

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('the sign-in page', () => {
  it('shows the BTM logo, the headline and Microsoft sign-in', () => {
    const { store } = renderApp(MEMBER);
    act(() => { void store.signOut(); });
    expect(screen.getByRole('img', { name: 'BTM Financial' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'log your day, see the team' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in with Microsoft' })).toBeTruthy();
    expect(screen.getByText('Use your @btm-financial.com account')).toBeTruthy();
  });

  it('frames the "can\'t get in" messages the same way', () => {
    renderApp('off@btm-financial.com');
    expect(screen.getByRole('img', { name: 'BTM Financial' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'log your day, see the team' })).toBeTruthy();
    expect(screen.getByText('Your access is switched off. Ask Deepak if that’s a mistake.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });

  it('explains, before setup, that sign-in switches on once the app is connected', () => {
    render(<NotSetUp />);
    expect(screen.getByRole('heading', { name: 'log your day, see the team' })).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Sign in with Microsoft' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByText('Sign-in switches on once BTM Team Log is connected to its database and BTM’s Microsoft 365. Deepak is setting this up; it takes a few minutes, once.')).toBeTruthy();
  });

  it('puts the BTM logo in the side menu', () => {
    renderApp(MEMBER);
    expect(screen.getByRole('navigation', { name: 'Main' }).querySelector('img[alt="BTM Financial"]')).toBeTruthy();
  });
});

describe('the sign-in page and the intro video', () => {
  it('does not show, load or even remember the video: it comes after signing in', () => {
    localStorage.setItem(introSeenKey(MEMBER), '1'); // so the signed-in page doesn't open it on the way
    const { store } = renderApp(MEMBER);
    act(() => { void store.signOut(); });
    expect(screen.getByRole('button', { name: 'Sign in with Microsoft' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: /Watch the intro/ })).toBeNull();
    expect(document.querySelector('iframe')).toBeNull(); // so the sign-in page never contacts YouTube
    expect(localStorage.length).toBe(1); // nothing written by the sign-in page itself
  });
});
