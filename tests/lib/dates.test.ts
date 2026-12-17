import { describe, expect, it } from 'vitest';
import { addDays, addMonths, daysBetween, formatDay, formatMoment, formatMonth, inWindow, istToday, isWeekday, monthDays, monthStart, weekDays, weekStart } from '../../src/lib/dates';

describe('India-time dates', () => {
  it('uses the India date even when the device is on US Pacific time', () => {
    expect(istToday(new Date('2026-12-17T11:30:00-08:00'))).toBe('2026-12-18');
  });
  it('switches day exactly at midnight India time', () => {
    expect(istToday(new Date('2026-12-17T18:29:00Z'))).toBe('2026-12-17');
    expect(istToday(new Date('2026-12-17T18:30:00Z'))).toBe('2026-12-18');
  });
  it('adds days across a year end', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });
  it('starts weeks on Monday', () => {
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
    expect(weekDays('2026-12-16')).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
  });
  it('counts days between two dates', () => {
    expect(daysBetween('2026-12-10', '2026-12-18')).toBe(8);
  });
  it('formats a day for people', () => {
    expect(formatDay('2026-12-18')).toBe('Fri 18 Dec');
  });
  it('treats today and the 6 days before as the edit window', () => {
    expect(inWindow('2026-12-18', '2026-12-18')).toBe(true);
    expect(inWindow('2026-12-12', '2026-12-18')).toBe(true);
    expect(inWindow('2026-12-11', '2026-12-18')).toBe(false);
    expect(inWindow('2026-12-19', '2026-12-18')).toBe(false);
  });
  it('works in months, across a year end', () => {
    expect(monthStart('2026-12-18')).toBe('2026-12-01');
    const dec = monthDays('2026-12-18');
    expect([dec.length, dec[0], dec[30]]).toEqual([31, '2026-12-01', '2026-12-31']);
    expect(monthDays('2027-02-10').length).toBe(28);
    expect(addMonths('2026-12-31', 1)).toBe('2027-01-01');
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-01');
    expect(formatMonth('2027-01-05')).toBe('January 2027');
  });
  it('knows working days', () => {
    expect(isWeekday('2026-12-18')).toBe(true);
    expect(isWeekday('2026-12-19')).toBe(false);
    expect(isWeekday('2026-12-20')).toBe(false);
  });
});

describe('formatMoment', () => {
  it('gives the India date and 12-hour time', () => {
    expect(formatMoment(Date.parse('2026-12-18T06:00:00Z'))).toBe('Fri 18 Dec, 11:30 am');
    expect(formatMoment(Date.parse('2026-12-17T18:31:00Z'))).toBe('Fri 18 Dec, 12:01 am');
    expect(formatMoment(Date.parse('2026-12-18T07:15:00Z'))).toBe('Fri 18 Dec, 12:45 pm');
    expect(formatMoment(Date.parse('2026-12-18T15:05:00Z'))).toBe('Fri 18 Dec, 8:35 pm');
  });
});
