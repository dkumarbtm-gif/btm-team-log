// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { render } from '@testing-library/preact';
import { INTRO_SEEN_KEY, introVideo } from '../../src/lib/intro-video';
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

describe('the intro video on the sign-in page', () => {
  const signedOut = () => {
    const view = renderApp(MEMBER);
    act(() => { void view.store.signOut(); });
    return view;
  };
  const dialog = () => screen.queryByRole('dialog', { name: 'How BTM Team Log works' });
  const signInButton = () => screen.getByRole('button', { name: 'Sign in with Microsoft' }) as HTMLButtonElement;

  it('opens by itself on the first visit in this browser, and remembers it', () => {
    signedOut();
    const d = dialog()!;
    expect(d).toBeTruthy();
    expect((within(d).getByTitle('BTM Team Log: how it works') as HTMLIFrameElement).getAttribute('src')).toBe(introVideo()!.embedUrl);
    expect(localStorage.getItem(INTRO_SEEN_KEY)).toBe('1');
  });

  it('does not open again on later visits, but "Watch the intro" opens it', () => {
    localStorage.setItem(INTRO_SEEN_KEY, '1');
    signedOut();
    expect(dialog()).toBeNull();
    const link = screen.getByRole('button', { name: /Watch the intro/ });
    link.focus();
    fireEvent.click(link);
    expect(dialog()).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(link); // focus goes back to where it was
  });

  it('closes with Close and by clicking outside, and then focus lands on the Sign in button', () => {
    signedOut();
    fireEvent.click(within(dialog()!).getByRole('button', { name: 'Close' }));
    expect(dialog()).toBeNull();
    expect(document.querySelector('iframe')).toBeNull(); // the player is removed, so the sound stops
    expect(document.activeElement).toBe(signInButton());
    fireEvent.click(screen.getByRole('button', { name: /Watch the intro/ }));
    fireEvent.click(document.querySelector('.dialog-backdrop')!);
    expect(dialog()).toBeNull();
  });

  it('never gets in the way of signing in: the button is live and works while the intro is open', async () => {
    signedOut();
    expect(dialog()).toBeTruthy();
    expect(signInButton().disabled).toBe(false);
    fireEvent.click(signInButton());
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeTruthy();
  });

  it('is not opened, and nothing breaks, when the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    signedOut();
    expect(dialog()).toBeNull();
    expect(signInButton().disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /Watch the intro/ }));
    expect(dialog()).toBeTruthy();
  });

  it('is left off the "can’t get in" pages', () => {
    renderApp('off@btm-financial.com');
    expect(dialog()).toBeNull();
    expect(screen.queryByRole('button', { name: /Watch the intro/ })).toBeNull();
  });
});
