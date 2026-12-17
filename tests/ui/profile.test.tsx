// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { MEMBER, renderApp } from './helpers';

afterEach(cleanup);
const PHOTO = 'data:image/jpeg;base64,/9j/AAAA';

describe('My profile', () => {
  it('is in the menu and saves your job title and phone', async () => {
    renderApp(MEMBER, '#/profile');
    expect(within(screen.getByRole('group', { name: 'Me' })).getByRole('link', { name: 'My profile' })).toBeTruthy();
    fireEvent.input(screen.getByRole('textbox', { name: 'Job title' }), { target: { value: 'Sales associate' } });
    fireEvent.input(screen.getByRole('textbox', { name: 'Phone' }), { target: { value: '+91 98765 43210' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText('Saved.')).toBeTruthy();
    expect((screen.getByRole('textbox', { name: 'Job title' }) as HTMLInputElement).value).toBe('Sales associate');
  });

  it('shows a clear message for a bad phone number', async () => {
    renderApp(MEMBER, '#/profile');
    fireEvent.input(screen.getByRole('textbox', { name: 'Phone' }), { target: { value: 'call me' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Use digits, spaces and + ( ) - only for the phone number.');
  });

  it('shows your photo in the side menu and on your summary', async () => {
    const { store } = renderApp(MEMBER, '#/summary');
    await act(async () => { await store.updateProfile({ photo: PHOTO, title: 'Sales associate' }); });
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(nav.querySelector(`img[src="${PHOTO}"]`)).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Profile' }).querySelector(`img[src="${PHOTO}"]`)).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Profile' })).getByText('Sales associate')).toBeTruthy();
  });

  it('can remove the photo', async () => {
    const { store } = renderApp(MEMBER, '#/profile');
    await act(async () => { await store.updateProfile({ photo: PHOTO }); });
    fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText('Saved.')).toBeTruthy();
    expect(document.querySelector(`img[src="${PHOTO}"]`)).toBeNull();
  });
});
