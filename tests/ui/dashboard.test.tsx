// @vitest-environment jsdom
// The Dashboard: everyone (or a leader's team) at a glance, today and this week.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { OWNER } from '../../src/lib/access';
import { INTRO_VIDEO_ID, introSeenKey, introVideo, introVideoUrls } from '../../src/lib/intro-video';
import { DIRECTOR, MEMBER, renderApp } from './helpers';

// The button tests don't depend on which video is configured.
vi.mock('../../src/lib/intro-video', async (orig) => {
  const real = await orig<typeof import('../../src/lib/intro-video')>();
  return { ...real, introVideo: () => real.introVideoUrls('abc123XYZ_-') };
});

// The intro video opens by itself the first time someone signs in; these tests are about the Dashboard, so they've seen it.
beforeEach(() => { for (const e of ['director@btm-financial.com', 'admin@btm-financial.com', OWNER, 'member1@btm-financial.com', 'member2@btm-financial.com']) localStorage.setItem(introSeenKey(e), '1'); });
afterEach(cleanup);
const KARAN = 'member2@btm-financial.com';
const ADMIN = 'admin@btm-financial.com';
const cards = () => within(screen.getByRole('region', { name: 'People' })).getAllByRole('link');
const names = () => cards().map((c) => c.querySelector('.dash-card-name')?.textContent);
const count = (label: string) => Number(within(screen.getByRole('group', { name: label })).getByText(/^\d+$/).textContent);

describe('the Dashboard', () => {
  it('shows Asha everyone, with today’s counts adding up', () => {
    renderApp(DIRECTOR, '#/dashboard');
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeTruthy();
    expect(count('On the team')).toBe(6);
    expect(count('Logged today') + count('Not logged yet')).toBe(6);
    expect(cards()).toHaveLength(7); // six on the team, and Vikram switched off
  });

  it('filters by department with the chips', () => {
    renderApp(DIRECTOR, '#/dashboard');
    const chips = screen.getByRole('group', { name: 'Department' });
    expect(within(chips).getAllByRole('button').map((b) => b.textContent)).toEqual(['All', 'Sales', 'No department']);
    fireEvent.click(within(chips).getByRole('button', { name: 'Sales' }));
    expect(names()).toEqual(['Karan Shah', 'Meera Iyer', 'Neha Gupta']);
  });

  it('each card says how the person is doing today and this week, and opens their page', () => {
    renderApp(DIRECTOR, '#/dashboard');
    const meera = screen.getByRole('link', { name: /^Meera Iyer\b/ });
    // A screen reader hears the whole card: who, and how they're doing.
    expect(meera.textContent).toMatch(/Done today: \d+/);
    expect(screen.getByRole('link', { name: /Meera Iyer.*(Logged today|Not logged yet|Overdue work).*Done today: \d+/ })).toBe(meera);
    expect(meera.getAttribute('href')).toBe('#/person/member1%40btm-financial.com');
    expect(within(meera).getByText('Sales')).toBeTruthy();
    expect(within(meera).getByText(/^(Logged today|Not logged yet|Overdue work)$/)).toBeTruthy();
    expect(within(meera).getByText(/^Done today: \d+$/)).toBeTruthy();
    expect(within(meera).getByRole('meter', { name: /^Days logged this week/ })).toBeTruthy();
    const vikram = screen.getByRole('link', { name: /^Vikram Das\b/ });
    expect(within(vikram).getByText('Switched off')).toBeTruthy();
  });

  it('a team leader sees only their team; members can’t open it', () => {
    renderApp(KARAN, '#/dashboard');
    expect(names()).toEqual(['Karan Shah', 'Meera Iyer', 'Neha Gupta']);
    expect(within(screen.getByRole('group', { name: 'My team' })).getByRole('link', { name: 'Dashboard' })).toBeTruthy();
    cleanup();
    renderApp(MEMBER, '#/dashboard');
    expect(screen.queryByRole('heading', { name: 'Dashboard' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Dashboard' })).toBeNull();
  });
});

describe('Watch how it works (the intro video)', () => {
  const button = () => screen.queryByRole('button', { name: 'Watch how it works' });

  it('is on the Dashboard for Directors, admins and the owner, and opens the video with captions in a dialog', () => {
    for (const who of [DIRECTOR, ADMIN, OWNER]) {
      renderApp(who, '#/dashboard');
      expect(button(), who).toBeTruthy();
      expect(screen.queryByRole('dialog')).toBeNull();
      fireEvent.click(button()!);
      const dialog = screen.getByRole('dialog', { name: 'How BTM Team Log works' });
      const frame = within(dialog).getByTitle('BTM Team Log: how it works') as HTMLIFrameElement;
      expect(frame.getAttribute('src')).toBe(introVideo()!.embedUrl);
      expect(frame.hasAttribute('allowfullscreen') || frame.getAttribute('allow')?.includes('fullscreen')).toBe(true);
      expect(within(dialog).getByRole('link', { name: /Open on YouTube/ }).getAttribute('href')).toBe(introVideo()!.watchUrl);
      cleanup();
    }
  });

  it('closes with the Close button, with Escape, and by clicking outside, and the video stops', () => {
    renderApp(DIRECTOR, '#/dashboard');
    button()!.focus();
    fireEvent.click(button()!);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('iframe')).toBeNull(); // removed, so the sound stops
    expect(document.activeElement).toBe(button()); // focus goes back to the button
    fireEvent.click(button()!);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(button()!);
    fireEvent.click(document.querySelector('.dialog-backdrop')!);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is not shown to team leaders or members', () => {
    renderApp(KARAN, '#/dashboard'); // a team leader sees the Dashboard, but not the video button
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeTruthy();
    expect(button()).toBeNull();
    cleanup();
    renderApp(MEMBER, '#/today');
    expect(button()).toBeNull();
  });
});

describe('the video address', () => {
  it('has the real video set (an unlisted YouTube video), so the button shows', async () => {
    const real = await vi.importActual<typeof import('../../src/lib/intro-video')>('../../src/lib/intro-video');
    expect(INTRO_VIDEO_ID).toBe('HGLI1aeHd1w');
    expect(real.introVideo()?.embedUrl).toContain('/embed/HGLI1aeHd1w');
  });

  it('embeds YouTube through the no-cookie host with captions on, and links to the plain watch page', () => {
    const v = introVideoUrls('abc123XYZ_-');
    const e = new URL(v.embedUrl);
    expect(e.origin).toBe('https://www.youtube-nocookie.com');
    expect(e.pathname).toBe('/embed/abc123XYZ_-');
    expect(e.searchParams.get('cc_load_policy')).toBe('1');
    expect(e.searchParams.get('rel')).toBe('0');
    expect(v.watchUrl).toBe('https://www.youtube.com/watch?v=abc123XYZ_-');
  });

  it('refuses anything that is not a YouTube video id', () => {
    expect(() => introVideoUrls('')).toThrow();
    expect(() => introVideoUrls('a/../b')).toThrow();
    expect(() => introVideoUrls('abc"onload="x')).toThrow();
  });
});
