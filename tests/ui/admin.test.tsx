// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { OWNER } from '../../src/lib/access';
import { DIRECTOR, renderApp } from './helpers';

afterEach(cleanup);

const row = (text: RegExp) => screen.getByRole('row', { name: text });

describe('People', () => {
  it('adds a person by normalised email and sends nothing', async () => {
    renderApp(OWNER, '#/people');
    fireEvent.input(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Asha' } });
    fireEvent.input(screen.getByRole('textbox', { name: 'Email' }), { target: { value: ' Asha.R@BTM-Financial.com ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add person' }));
    const r = await screen.findByRole('row', { name: /asha\.r@btm-financial\.com/ });
    expect(within(r).getByText('Not sent')).toBeTruthy();
  });

  it('shows the branded invite before anything is sent', async () => {
    renderApp(OWNER, '#/people');
    fireEvent.click(within(row(/member1@btm-financial\.com/)).getByRole('button', { name: 'Send invite' }));
    const dialog = screen.getByRole('dialog', { name: 'Invite Meera Iyer' });
    expect(within(dialog).getByText('member1@btm-financial.com')).toBeTruthy();
    expect(within(dialog).getByText("You're invited to BTM Team Log")).toBeTruthy();
    expect(within(dialog).getByTitle('Email preview')).toBeTruthy();
    // On this Mac there is no Microsoft sign-in, so sending is switched off with a note.
    expect((within(dialog).getByRole('button', { name: 'Send from my Outlook' }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(dialog).getByText('Sending works on the live site, where you sign in with Microsoft.')).toBeTruthy();
    const plain = within(dialog).getByRole('link', { name: 'Open a plain email instead' }) as HTMLAnchorElement;
    expect(plain.href.startsWith('mailto:member1@btm-financial.com?subject=')).toBe(true);
    fireEvent.click(plain);
    expect(await within(row(/member1@btm-financial\.com/)).findByText('Invited 18 Dec')).toBeTruthy();
  });

  it('lets you preview the invite email and send yourself a test first', () => {
    renderApp(OWNER, '#/people');
    fireEvent.click(screen.getByRole('button', { name: 'Preview the invite email' }));
    const dialog = screen.getByRole('dialog', { name: 'Invite email preview' });
    expect(within(dialog).getByTitle('Email preview')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Send a test to me' })).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Send from my Outlook' })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(within(row(/member1@btm-financial\.com/)).getByRole('button', { name: 'Send invite' }));
    expect(within(screen.getByRole('dialog', { name: 'Invite Meera Iyer' })).getByRole('button', { name: 'Send a test to me' })).toBeTruthy();
  });

  it('closes the invite without sending', () => {
    renderApp(OWNER, '#/people');
    fireEvent.click(within(row(/member1@btm-financial\.com/)).getByRole('button', { name: 'Send invite' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(row(/member1@btm-financial\.com/)).getByText('Not sent')).toBeTruthy();
  });

  it('locks the owner\'s admin and on/off switches', () => {
    renderApp(OWNER, '#/people');
    const r = row(/dkumar@btm-financial\.com/);
    expect((within(r).getByRole('checkbox', { name: /^Admin/ }) as HTMLInputElement).disabled).toBe(true);
    expect((within(r).getByRole('checkbox', { name: /^On/ }) as HTMLInputElement).disabled).toBe(true);
  });

  it('offers Remove only for people with no history', () => {
    renderApp(OWNER, '#/people');
    expect(within(row(/member1@btm-financial\.com/)).queryByRole('button', { name: 'Remove' })).toBeNull();
    expect(within(row(/member3@btm-financial\.com/)).getByRole('button', { name: 'Remove' })).toBeTruthy();
  });

  it('makes someone a Director', async () => {
    renderApp(OWNER, '#/people');
    fireEvent.click(within(row(/member2@btm-financial\.com/)).getByRole('checkbox', { name: /^Director/ }));
    expect(((await within(row(/member2@btm-financial\.com/)).findByRole('checkbox', { name: /^Director/ })) as HTMLInputElement).checked).toBe(true);
  });

  it('makes other admins wait for a first sign-in before roles can be given', () => {
    renderApp('admin@btm-financial.com', '#/people');
    const r = row(/member3@btm-financial\.com/);
    expect((within(r).getByRole('checkbox', { name: /^Director/ }) as HTMLInputElement).disabled).toBe(true);
    expect((within(r).getByRole('checkbox', { name: /^Admin/ }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole('checkbox', { name: 'Admin' })).toBeNull();
  });

  it('lets the owner add someone as admin in one step', async () => {
    renderApp(OWNER, '#/people');
    fireEvent.input(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Priya Nair' } });
    fireEvent.input(screen.getByRole('textbox', { name: 'Email' }), { target: { value: 'pnair@btm-financial.com' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Admin' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add person' }));
    const r = await screen.findByRole('row', { name: /pnair@btm-financial\.com/ });
    expect((within(r).getByRole('checkbox', { name: /^Admin/ }) as HTMLInputElement).checked).toBe(true);
  });

  it('is for admins only', () => {
    renderApp(DIRECTOR, '#/people');
    expect(screen.queryByRole('button', { name: 'Add person' })).toBeNull();
    expect(screen.getByText('Your log is visible to you, Directors and admins.')).toBeTruthy();
  });
});

describe('Projects', () => {
  it('retiring a project takes it out of the project picker', async () => {
    renderApp(OWNER, '#/projects');
    fireEvent.click(within(row(/BTM Website/)).getByRole('button', { name: 'Retire' }));
    expect(await within(row(/BTM Website/)).findByRole('button', { name: 'Bring back' })).toBeTruthy();
    window.location.hash = '#/today';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    const picker = await screen.findByRole('combobox', { name: 'Project' });
    const options = () => [...document.getElementById(picker.getAttribute('list')!)!.querySelectorAll('option')].map((o) => o.getAttribute('value'));
    await waitFor(() => expect(options()).toContain('Growth Desk'));
    expect(options()).not.toContain('BTM Website');
  });

  it('adds a project', async () => {
    renderApp(OWNER, '#/projects');
    fireEvent.input(screen.getByRole('textbox', { name: 'New project' }), { target: { value: 'Client onboarding' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add project' }));
    expect(await screen.findByRole('row', { name: /Client onboarding/ })).toBeTruthy();
  });
});

describe('People: department and team leader', () => {
  const addForm = () => screen.getByRole('button', { name: 'Add person' }).closest('form') as HTMLElement;

  it('adds a person with a department and a team leader in one go', async () => {
    const { store } = renderApp(OWNER, '#/people');
    const form = addForm();
    fireEvent.input(within(form).getByRole('textbox', { name: 'Name' }), { target: { value: 'Sam Roy' } });
    fireEvent.input(within(form).getByRole('textbox', { name: 'Email' }), { target: { value: 'sam@btm-financial.com' } });
    fireEvent.input(within(form).getByRole('combobox', { name: 'Department' }), { target: { value: 'Sales' } });
    fireEvent.change(within(form).getByRole('combobox', { name: 'Team leader' }), { target: { value: 'member2@btm-financial.com' } });
    await act(async () => { fireEvent.click(within(form).getByRole('button', { name: 'Add person' })); });
    expect(store.listPeople().find((p) => p.email === 'sam@btm-financial.com')).toMatchObject({ department: 'Sales', lead: 'member2@btm-financial.com', leadName: 'Karan Shah' });
    expect((screen.getByRole('combobox', { name: 'Department: Sam Roy' }) as HTMLInputElement).value).toBe('Sales');
  });

  it('suggests departments already in use, and offers only people who have signed in as leaders', () => {
    renderApp(OWNER, '#/people');
    const form = addForm();
    const list = document.getElementById((within(form).getByRole('combobox', { name: 'Department' }) as HTMLInputElement).getAttribute('list')!)!;
    expect([...list.querySelectorAll('option')].map((o) => o.getAttribute('value'))).toEqual(['Sales']);
    const leaders = [...(within(form).getByRole('combobox', { name: 'Team leader' }) as HTMLSelectElement).options].map((o) => o.textContent);
    expect(leaders).toContain('Karan Shah');
    expect(leaders).not.toContain('Neha Gupta'); // never signed in
  });

  it('changes someone’s department from their row', async () => {
    const { store } = renderApp(OWNER, '#/people');
    const field = screen.getByRole('combobox', { name: 'Department: Meera Iyer' });
    fireEvent.input(field, { target: { value: 'Operations' } });
    await act(async () => { fireEvent.change(field, { target: { value: 'Operations' } }); });
    expect(store.listPeople().find((p) => p.email === 'member1@btm-financial.com')?.department).toBe('Operations');
  });
});
