import { describe, expect, it } from 'vitest';
import { canChangeStatus, canDelete, canEditFully, cleanText, daysOpen, isOpen, isOverdue, linesForDay, STATUS_LABEL, textError } from '../../src/lib/items';
import type { Item } from '../../src/store/types';

const line = (o: Partial<Item>): Item => ({ id: '1', owner: 'a@btm-financial.com', text: 'x x x', status: 'progress', project: null, date: '2026-12-01', target: null, doneDate: null, createdAt: 0, updatedAt: 0, assignedBy: null, assignedByName: null, commentCount: 0, details: null, ...o });

describe('line text', () => {
  it('collapses pasted multi-line and padded text to one line', () => {
    expect(cleanText('  Client emails:\n  RBCC   follow-up ')).toBe('Client emails: RBCC follow-up');
  });
  it('explains short and long text', () => {
    expect(textError('ab')).toBe('Write at least 3 characters.');
    expect(textError('   \n  ')).toBe('Write at least 3 characters.');
    expect(textError('x'.repeat(121))).toBe('Keep it to one short line (120 characters at most).');
    expect(textError('x'.repeat(120))).toBeNull();
    expect(textError('Website review with Arun')).toBeNull();
  });
  it('labels the four statuses', () => {
    expect(STATUS_LABEL).toEqual({ done: 'Done', progress: 'In progress', planned: 'Planned', waiting: 'Waiting' });
  });
});

describe('open and overdue', () => {
  it('treats everything but done as open', () => {
    expect(isOpen({ status: 'waiting' })).toBe(true);
    expect(isOpen({ status: 'done' })).toBe(false);
  });
  it('is overdue only when past the target and not done', () => {
    expect(isOverdue(line({ target: '2026-12-17' }), '2026-12-18')).toBe(true);
    expect(isOverdue(line({ target: '2026-12-18' }), '2026-12-18')).toBe(false);
    expect(isOverdue(line({ target: null }), '2026-12-18')).toBe(false);
    expect(isOverdue(line({ status: 'done', target: '2026-12-01', doneDate: '2026-12-05' }), '2026-12-18')).toBe(false);
  });
  it('counts days open from the line date', () => {
    expect(daysOpen(line({ date: '2026-12-15' }), '2026-12-18')).toBe(3);
  });
});

describe('edit window', () => {
  it('allows full edits for the last 7 days only', () => {
    expect(canEditFully(line({ date: '2026-12-12' }), '2026-12-18')).toBe(true);
    expect(canEditFully(line({ date: '2026-12-11' }), '2026-12-18')).toBe(false);
  });
  it('lets old open lines change status but not old done lines', () => {
    expect(canChangeStatus(line({ date: '2026-11-01' }), '2026-12-18')).toBe(true);
    expect(canChangeStatus(line({ date: '2026-11-01', status: 'done', doneDate: '2026-11-02' }), '2026-12-18')).toBe(false);
  });
  it('lets old open lines be deleted but not old done lines', () => {
    expect(canDelete(line({ date: '2026-11-01' }), '2026-12-18')).toBe(true);
    expect(canDelete(line({ date: '2026-11-01', status: 'done', doneDate: '2026-11-01' }), '2026-12-18')).toBe(false);
    expect(canDelete(line({ date: '2026-12-18', status: 'done', doneDate: '2026-12-18' }), '2026-12-18')).toBe(true);
  });
});

describe('lines for a day', () => {
  it('shows the day\'s own lines, then older lines finished that day', () => {
    const items = [
      line({ id: 'b', date: '2026-12-10', status: 'done', doneDate: '2026-12-18' }),
      line({ id: 'a', date: '2026-12-18', status: 'done', doneDate: '2026-12-18' }),
      line({ id: 'c', date: '2026-12-17' }),
    ];
    expect(linesForDay(items, '2026-12-18').map((i) => i.id)).toEqual(['a', 'b']);
  });
});
