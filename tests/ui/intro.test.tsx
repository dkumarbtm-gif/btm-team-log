// @vitest-environment jsdom
// The intro video after signing in: once for each person in each browser, and always there to watch again.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { OWNER } from '../../src/lib/access';
import { introSeenKey, introVideo } from '../../src/lib/intro-video';
import { DIRECTOR, MEMBER, renderApp } from './helpers';

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const dialog = () => screen.queryByRole('dialog', { name: 'How BTM Team Log works' });
const watch = () => screen.queryByRole('button', { name: /Watch the intro/ });
const KARAN = 'member2@btm-financial.com'; // a team leader

describe('the intro video after signing in', () => {
  it('opens by itself the first time each person signs in, whoever they are, with captions on', () => {
    for (const who of [MEMBER, KARAN, DIRECTOR, OWNER]) {
      renderApp(who);
      const d = dialog();
      expect(d, who).toBeTruthy();
      expect((within(d!).getByTitle('BTM Team Log: how it works') as HTMLIFrameElement).getAttribute('src')).toBe(introVideo()!.embedUrl);
      expect(localStorage.getItem(introSeenKey(who))).toBe('1');
      cleanup();
    }
  });

  it('does not open again for that person in this browser, but does for someone else who signs in here', () => {
    renderApp(MEMBER);
    expect(dialog()).toBeTruthy();
    cleanup();
    renderApp(MEMBER);
    expect(dialog()).toBeNull();
    cleanup();
    renderApp(DIRECTOR);
    expect(dialog()).toBeTruthy();
  });

  it('remembers people by their email, however it is written', () => {
    expect(introSeenKey(' Member1@BTM-Financial.com ')).toBe(introSeenKey(MEMBER));
  });

  it('is there to watch again under the name in the side panel, for everyone, and closes with Close, Escape or a click outside', () => {
    localStorage.setItem(introSeenKey(MEMBER), '1');
    renderApp(MEMBER);
    expect(dialog()).toBeNull();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const link = within(nav).getByRole('button', { name: /Watch the intro/ });
    link.focus();
    fireEvent.click(link);
    expect(dialog()).toBeTruthy();
    fireEvent.click(within(dialog()!).getByRole('button', { name: 'Close' }));
    expect(dialog()).toBeNull();
    expect(document.querySelector('iframe')).toBeNull(); // the player is removed, so the sound stops
    expect(document.activeElement).toBe(link);
    fireEvent.click(link);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(dialog()).toBeNull();
    fireEvent.click(link);
    fireEvent.click(document.querySelector('.dialog-backdrop')!);
    expect(dialog()).toBeNull();
  });

  it('never blocks the app: it is a pop-up over a page that is already there, and focus goes back to the page', () => {
    renderApp(MEMBER, '#/today');
    expect(dialog()).toBeTruthy();
    expect(screen.getByRole('link', { name: 'My day' })).toBeTruthy(); // the app behind it is fully built
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'My day' })); // the page they are on
  });

  it('does not open by itself, and breaks nothing, when the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    renderApp(MEMBER);
    expect(dialog()).toBeNull();
    fireEvent.click(watch()!);
    expect(dialog()).toBeTruthy();
  });

  it('leaves the Dashboard’s Watch how it works button as it was, and the other pages alone', () => {
    localStorage.setItem(introSeenKey(DIRECTOR), '1');
    renderApp(DIRECTOR, '#/dashboard');
    expect(screen.getByRole('button', { name: 'Watch how it works' })).toBeTruthy();
    expect(watch()).toBeTruthy();
  });

  it('is not offered to someone who cannot get in', () => {
    renderApp('off@btm-financial.com');
    expect(dialog()).toBeNull();
    expect(watch()).toBeNull();
  });
});
