import { describe, expect, it } from 'vitest';
import { parseTracker, trackerLines } from '../../src/lib/tracker';
import { FILE } from '../fixtures/tracker-file';


describe('reading the Daily Tracker', () => {
  it('parses the tracker file without running it', () => {
    const t = parseTracker(FILE);
    expect(t.projects.map((p) => p.id)).toEqual(['growth', 'it']);
    expect(t.days.length).toBe(3);
  });

  it('refuses something that isn’t a tracker file', () => {
    expect(() => parseTracker('<html>Not found</html>')).toThrow('That doesn’t look like the Daily Tracker’s data file.');
    expect(() => parseTracker('window.TRACKER = {"days": 3};')).toThrow('That doesn’t look like the Daily Tracker’s data file.');
  });

  it('turns days and Up next into lines with fixed ids', () => {
    const lines = trackerLines(parseTracker(FILE), '2026-12-18');
    expect(lines.slice(0, 3).map((l) => l.id)).toEqual(['tracker-2026-11-05-00', 'tracker-2026-11-05-01', 'tracker-2026-12-17-00']);
    expect(lines.slice(3).every((l) => /^tracker-next-[0-9a-f]{8}$/.test(l.id))).toBe(true);
    expect(lines[0]).toEqual({ id: 'tracker-2026-11-05-00', text: 'Set up Claude on the work PC', status: 'done', project: 'it', date: '2026-11-05', target: null, doneDate: '2026-11-05' });
    // A past day's items are what was worked on that day; open work comes from Up next.
    expect(lines[2]).toMatchObject({ text: 'Website review with Arun', status: 'done', doneDate: '2026-12-17', date: '2026-12-17' });
    expect(lines[3]).toMatchObject({ status: 'progress', project: 'growth', date: '2026-12-18' });
    expect(lines[4]).toMatchObject({ status: 'waiting', project: null });
  });

  it('leaves today\'s items for a later run, when the day is over', () => {
    const lines = trackerLines(parseTracker(FILE), '2026-12-17');
    expect(lines.some((l) => l.id.startsWith('tracker-2026-12-17'))).toBe(false);
  });

  it('names Up next items by their words, so a reordered list doesn\'t duplicate them', () => {
    const a = trackerLines(parseTracker(FILE), '2026-12-18').filter((l) => l.id.startsWith('tracker-next-'));
    const swapped = FILE.replace('"next": [', '"next": [{"p":"it","t":"A brand new thing","s":"planned"},');
    const b = trackerLines(parseTracker(swapped), '2026-12-18').filter((l) => l.id.startsWith('tracker-next-'));
    expect(b.map((l) => l.id)).toEqual(expect.arrayContaining(a.map((l) => l.id)));
    expect(b.length).toBe(3);
  });

  it('skips damaged entries instead of failing', () => {
    const bad = FILE.replace('"date":"2026-11-05"', '"date":"2026-02-30"').replace('{"id":"it",', '{"id":"i/t",').replace('"items":[{"p":"growth","t":"  Website', '"items":[null,{"p":"growth","t":"  Website');
    const t = parseTracker(bad);
    expect(t.projects.map((p) => p.id)).toEqual(['growth']);
    const lines = trackerLines(t, '2026-12-18');
    expect(lines.some((l) => l.date === '2026-02-30')).toBe(false);
    expect(lines.some((l) => l.text === 'Website review with Arun')).toBe(true);
  });

  it('shortens a line longer than 250 characters', () => {
    const long = trackerLines(parseTracker(FILE), '2026-12-18')[1].text;
    expect(long.length).toBe(250);
    expect(long.endsWith('…')).toBe(true);
  });
});
