// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, screen } from '@testing-library/preact';
import { MEMBER, renderApp } from './helpers';

afterEach(cleanup);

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

  it('puts the BTM logo in the side menu', () => {
    renderApp(MEMBER);
    expect(screen.getByRole('navigation', { name: 'Main' }).querySelector('img[alt="BTM Financial"]')).toBeTruthy();
  });
});
