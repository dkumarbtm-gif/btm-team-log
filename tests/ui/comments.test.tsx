// @vitest-environment jsdom
// Two-way comments under a line: the person, their leader and admins talk; Directors read.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { DIRECTOR, MEMBER, renderApp } from './helpers';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const KARAN = 'member2@btm-financial.com';
const MEERAS_PAGE = '#/person/member1%40btm-financial.com';
const TEXT = 'Draft the December newsletter';

const go = (hash: string) => act(() => {
  window.location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
});
const lineItem = (text: string) => screen.getAllByText(text).map((el) => el.closest('li.line')).find(Boolean) as HTMLElement;
const thread = (line: HTMLElement) => within(line).getByRole('region', { name: 'Comments' });

/** Meera logs a line; then Karan opens her page and comments on it. */
async function karanComments() {
  const r = renderApp(MEMBER, '#/today');
  await act(async () => { await r.store.addItem({ text: TEXT, status: 'progress', project: null, date: '2026-12-18', target: null }); });
  act(() => { r.store.viewAs(KARAN); });
  go(MEERAS_PAGE);
  fireEvent.click(within(lineItem(TEXT)).getByRole('button', { name: 'Comment' }));
  const t = thread(lineItem(TEXT));
  fireEvent.input(within(t).getByRole('textbox', { name: 'Write a comment' }), { target: { value: 'Please add the events section' } });
  await act(async () => { fireEvent.click(within(t).getByRole('button', { name: 'Post' })); });
  return r;
}
async function meeraOpensHerLine(r: Awaited<ReturnType<typeof karanComments>>, button: string) {
  act(() => { r.store.viewAs(MEMBER); });
  go('#/today');
  fireEvent.click(within(lineItem(TEXT)).getByRole('button', { name: button }));
  return thread(lineItem(TEXT));
}

describe('comments', () => {
  it('Karan comments on Meera’s line; she sees “1 comment”, reads it and replies', async () => {
    const r = await karanComments();
    const t = await meeraOpensHerLine(r, '1 comment');
    expect(within(t).getByText('Karan Shah')).toBeTruthy();
    expect(within(t).getByText('Please add the events section')).toBeTruthy();
    expect(within(t).getByText(/11:30/)).toBeTruthy(); // India time
    fireEvent.input(within(t).getByRole('textbox', { name: 'Write a comment' }), { target: { value: 'Added it' } });
    await act(async () => { fireEvent.click(within(t).getByRole('button', { name: 'Post' })); });
    expect(within(thread(lineItem(TEXT))).getByText('Added it')).toBeTruthy();
    expect(within(lineItem(TEXT)).getByRole('button', { name: '2 comments' })).toBeTruthy();
  });

  it('Asha reads the conversation but has no box to write in', async () => {
    const r = await karanComments();
    act(() => { r.store.viewAs(DIRECTOR); });
    go('#/summary');
    go(MEERAS_PAGE);
    fireEvent.click(within(lineItem(TEXT)).getByRole('button', { name: '1 comment' }));
    const t = thread(lineItem(TEXT));
    expect(within(t).getByText('Please add the events section')).toBeTruthy();
    expect(within(t).queryByRole('textbox')).toBeNull();
  });

  it('a Director sees no Comment button on a line nobody has commented on', () => {
    renderApp(DIRECTOR, MEERAS_PAGE);
    const anyLine = document.querySelector('li.line') as HTMLElement;
    expect(within(anyLine).queryByRole('button', { name: 'Comment' })).toBeNull();
  });

  it('the box holds 500 characters, and an empty comment shows the limit', async () => {
    const r = await karanComments();
    const t = await meeraOpensHerLine(r, '1 comment');
    const box = within(t).getByRole('textbox', { name: 'Write a comment' }) as HTMLTextAreaElement;
    expect(box.maxLength).toBe(500);
    fireEvent.input(box, { target: { value: '   ' } });
    await act(async () => { fireEvent.click(within(t).getByRole('button', { name: 'Post' })); });
    expect((await within(thread(lineItem(TEXT))).findByRole('alert')).textContent).toBe('Write a comment of up to 500 characters.');
  });

  it('Meera deletes her own reply, but not Karan’s comment', async () => {
    const r = await karanComments();
    const t = await meeraOpensHerLine(r, '1 comment');
    fireEvent.input(within(t).getByRole('textbox', { name: 'Write a comment' }), { target: { value: 'Added it' } });
    await act(async () => { fireEvent.click(within(t).getByRole('button', { name: 'Post' })); });
    const items = within(thread(lineItem(TEXT))).getAllByRole('listitem');
    expect(within(items[0]).queryByRole('button', { name: 'Delete comment' })).toBeNull();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await act(async () => { fireEvent.click(within(items[1]).getByRole('button', { name: 'Delete comment' })); });
    expect(within(thread(lineItem(TEXT))).queryByText('Added it')).toBeNull();
    expect(within(lineItem(TEXT)).getByRole('button', { name: '1 comment' })).toBeTruthy();
  });
});
