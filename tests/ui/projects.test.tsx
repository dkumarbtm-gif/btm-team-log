// @vitest-environment jsdom
// Logging with your own projects (type a new name or reuse one) and details under a line.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/preact';
import type { Project } from '../../src/store/types';
import { MEMBER, renderApp } from './helpers';

afterEach(cleanup);
const KARAN = 'member2@btm-financial.com';

const go = (hash: string) => act(() => {
  window.location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
});
const addBox = () => screen.getByRole('button', { name: 'Log task' }).closest('form') as HTMLElement;
const lineItem = (text: string) => screen.getAllByText(text).map((el) => el.closest('li.line')).find(Boolean) as HTMLElement;
async function logTask(text: string, o: { project?: string; details?: string } = {}) {
  const box = addBox();
  fireEvent.input(within(box).getByRole('textbox', { name: 'New task' }), { target: { value: text } });
  fireEvent.change(within(box).getByRole('combobox', { name: 'Status' }), { target: { value: 'progress' } });
  if (o.project !== undefined) fireEvent.input(within(box).getByRole('combobox', { name: 'Project' }), { target: { value: o.project } });
  if (o.details !== undefined) {
    fireEvent.click(within(box).getByRole('button', { name: 'Add details' }));
    fireEvent.input(within(box).getByRole('textbox', { name: 'Details' }), { target: { value: o.details } });
  }
  await act(async () => { fireEvent.click(within(box).getByRole('button', { name: 'Log task' })); });
  await screen.findAllByText(text); // saving adds the project first, then the line
}

describe('project description and links on My projects', () => {
  const films = () => screen.getByRole('row', { name: /^Films/ });
  it('the owner adds a description and links; they show under the project and open in a new tab', async () => {
    renderApp(MEMBER, '#/projects');
    fireEvent.click(within(films()).getByRole('button', { name: 'Details' }));
    fireEvent.input(screen.getByRole('textbox', { name: 'Description for Films' }), { target: { value: 'Explainer videos for our apps' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add link' }));
    fireEvent.input(screen.getByRole('textbox', { name: 'Link 1 label' }), { target: { value: 'Showreel' } });
    fireEvent.input(screen.getByRole('textbox', { name: 'Link 1 address' }), { target: { value: 'https://films.example.com' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save details' })); });
    expect(within(films()).getByText('Explainer videos for our apps')).toBeTruthy();
    const link = within(films()).getByRole('link', { name: 'Showreel' });
    expect(link.getAttribute('href')).toBe('https://films.example.com');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('an address that isn’t a web address shows an error and saves nothing', async () => {
    renderApp(MEMBER, '#/projects');
    fireEvent.click(within(films()).getByRole('button', { name: 'Details' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add link' }));
    fireEvent.input(screen.getByRole('textbox', { name: 'Link 1 label' }), { target: { value: 'Run' } });
    fireEvent.input(screen.getByRole('textbox', { name: 'Link 1 address' }), { target: { value: 'javascript:alert(1)' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save details' })); });
    expect((await screen.findByRole('alert')).textContent).toMatch(/web address/);
    expect(within(films()).queryByRole('link')).toBeNull();
  });
});

describe('your own projects', () => {
  it('typing a new project name while logging adds it to My projects and tags the line', async () => {
    renderApp(MEMBER, '#/today');
    await logTask('Plan the January campaign', { project: 'Q1 Planning' });
    expect(within(lineItem('Plan the January campaign')).getByText('Q1 Planning')).toBeTruthy();
    go('#/projects');
    expect(screen.getAllByText('Q1 Planning')).toHaveLength(1);
  });

  it('editing a line’s words keeps its project as it is, even a retired one', async () => {
    const { store } = renderApp(MEMBER, '#/today');
    let id = '';
    await act(async () => { id = await store.addProject('Old stuff'); });
    await logTask('Tidy the prospect sheet', { project: 'Old stuff' });
    await act(async () => { await store.updateProject(id, { active: false }); });
    fireEvent.click(within(lineItem('Tidy the prospect sheet')).getByRole('button', { name: 'Edit' }));
    const form = screen.getByRole('textbox', { name: 'Line text' }).closest('form') as HTMLElement;
    fireEvent.input(within(form).getByRole('textbox', { name: 'Line text' }), { target: { value: 'Tidy the prospect sheet again' } });
    await act(async () => { fireEvent.click(within(form).getByRole('button', { name: 'Save' })); });
    await screen.findAllByText('Tidy the prospect sheet again');
    expect(within(lineItem('Tidy the prospect sheet again')).getByText('Old stuff')).toBeTruthy();
    let projects: Project[] = [];
    store.watchProjects((p) => { projects = p; })();
    expect(projects.find((p) => p.id === id)?.active).toBe(false);
  });

  it('a refused edit doesn’t add the project typed into it', async () => {
    const { store } = renderApp(MEMBER, '#/today');
    await logTask('Call the two new leads');
    fireEvent.click(within(lineItem('Call the two new leads')).getByRole('button', { name: 'Edit' }));
    const form = screen.getByRole('textbox', { name: 'Line text' }).closest('form') as HTMLElement;
    fireEvent.input(within(form).getByRole('textbox', { name: 'Line text' }), { target: { value: 'ab' } });
    fireEvent.input(within(form).getByRole('combobox', { name: 'Project' }), { target: { value: 'Stray idea' } });
    await act(async () => { fireEvent.click(within(form).getByRole('button', { name: 'Save' })); });
    let projects: Project[] = [];
    store.watchProjects((p) => { projects = p; })();
    expect(projects.map((p) => p.name)).not.toContain('Stray idea');
  });

  it('typing a name you already have reuses that project', async () => {
    renderApp(MEMBER, '#/today');
    await logTask('Follow up with the bank list', { project: 'growth desk' });
    expect(within(lineItem('Follow up with the bank list')).getByText('Growth Desk')).toBeTruthy();
    go('#/projects');
    expect(screen.getAllByText('Growth Desk')).toHaveLength(1);
  });

  it('suggests only your own active projects', () => {
    renderApp(MEMBER, '#/today');
    const box = addBox();
    const list = document.getElementById((within(box).getByRole('combobox', { name: 'Project' }) as HTMLInputElement).getAttribute('list')!)!;
    const names = [...list.querySelectorAll('option')].map((o) => o.getAttribute('value'));
    expect(names).toContain('Growth Desk');
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('details', () => {
  it('added when logging, opened from the line, and edited', async () => {
    renderApp(MEMBER, '#/today');
    await logTask('Draft the December newsletter', { details: 'Sections: events, wins.\nSend to Karan first.' });
    const line = lineItem('Draft the December newsletter');
    fireEvent.click(within(line).getByRole('button', { name: 'Details' }));
    expect(within(lineItem('Draft the December newsletter')).getByText(/Send to Karan first/)).toBeTruthy();
    fireEvent.click(within(lineItem('Draft the December newsletter')).getByRole('button', { name: 'Edit' }));
    const box = screen.getByRole('textbox', { name: 'Details' }) as HTMLTextAreaElement;
    expect(box.value).toBe('Sections: events, wins.\nSend to Karan first.');
    fireEvent.input(box, { target: { value: 'Sections: events, wins, new joiners.' } });
    await act(async () => { fireEvent.click(within(box.closest('form') as HTMLElement).getByRole('button', { name: 'Save' })); });
    await screen.findAllByText('Draft the December newsletter'); // the details stay open after saving
    expect(within(lineItem('Draft the December newsletter')).getByText('Sections: events, wins, new joiners.')).toBeTruthy();
  });

  it('a line without details has no Details link', () => {
    renderApp(MEMBER, '#/today');
    const anyLine = document.querySelector('li.line') as HTMLElement;
    expect(within(anyLine).queryByRole('button', { name: 'Details' })).toBeNull();
  });
});

describe('assigning with projects and details', () => {
  it('Karan picks from Meera’s projects and adds details; Meera sees them', async () => {
    const { store } = renderApp(KARAN, '#/person/member1%40btm-financial.com');
    const form = screen.getByRole('region', { name: 'Assign a task to Meera Iyer' });
    const projectBox = within(form).getByRole('combobox', { name: 'Project' }) as HTMLSelectElement;
    const values = [...projectBox.options].map((o) => o.value).filter(Boolean);
    expect(values.length).toBeGreaterThan(0);
    expect(values.every((v) => v.endsWith('-member1'))).toBe(true);
    fireEvent.input(within(form).getByRole('textbox', { name: 'Task for Meera Iyer' }), { target: { value: 'Review the Q4 numbers' } });
    fireEvent.change(projectBox, { target: { value: 'p1-member1' } });
    fireEvent.input(within(form).getByRole('textbox', { name: 'Details' }), { target: { value: 'Start with the summary tab' } });
    await act(async () => { fireEvent.click(within(form).getByRole('button', { name: 'Assign task' })); });
    act(() => { store.viewAs(MEMBER); });
    go('#/today');
    const line = lineItem('Review the Q4 numbers');
    expect(within(line).getByText('Growth Desk')).toBeTruthy();
    fireEvent.click(within(line).getByRole('button', { name: 'Details' }));
    expect(within(lineItem('Review the Q4 numbers')).getByText('Start with the summary tab')).toBeTruthy();
  });
});
