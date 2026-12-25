/** Our own line drawings, picked by words in the department's name; any other department gets the group of people. */
const DRAWINGS: Array<[RegExp, string]> = [
  [/\b(sales|growth|business)\b/i, 'M4 16.5l5.5-5.5 3.5 3.5L20 7.5M15 7.5h5v5'],
  [/\b(hr|human|people|talent|recruit\w*)\b/i, 'M9.5 11a3 3 0 100-6 3 3 0 000 6zM4 19c.5-3.2 2.6-5 5.5-5s5 1.8 5.5 5M16 10.5l1.8 1.8 3.2-3.6'],
  [/\b(clients?|customers?|service|support)\b/i, 'M5 5h14a1 1 0 011 1v9a1 1 0 01-1 1h-7.5L7.5 20v-4H5a1 1 0 01-1-1V6a1 1 0 011-1zM8 9h8M8 12h5'],
  [/\b(finance|accounts?|accounting|tax|audit)\b/i, 'M5 8h14a1 1 0 011 1v9a1 1 0 01-1 1H5a1 1 0 01-1-1V9a1 1 0 011-1zM6 8l10-3.5V8M16 13.5h.01'],
  [/\b(operations?|admin|compliance|legal)\b/i, 'M7 5h10a1 1 0 011 1v13a1 1 0 01-1 1H7a1 1 0 01-1-1V6a1 1 0 011-1zM9.5 5V3.8h5V5M9 13l2.2 2.2L15 11'],
  [/\b(it|ai|tech\w*|product|engineering|development)\b/i, 'M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 6l-3 12'],
  [/\b(marketing|brand|design|content|media|films?)\b/i, 'M4 10v4h3l8 4V6l-8 4H4zM18 9.5a4 4 0 010 5'],
];
const GROUP = 'M9 11a3 3 0 100-6 3 3 0 000 6zM3.5 19c.5-3.2 2.6-5 5.5-5s5 1.8 5.5 5M15.5 5.3a3 3 0 010 5.4M17 14.3c2 .6 3.2 2.2 3.5 4.7';
const EVERYONE = 'M5 4h5v5H5zM14 4h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z';

/** `department` null: everyone. */
export function DepartmentIcon({ department, size = 44 }: { department: string | null; size?: number }) {
  const path = department === null ? EVERYONE : DRAWINGS.find(([words]) => words.test(department))?.[1] ?? GROUP;
  return (
    <span class="dept-icon" aria-hidden="true" style={{ width: `${size}px`, height: `${size}px` }}>
      <svg viewBox="0 0 24 24" width={size * 0.55} height={size * 0.55} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={path} /></svg>
    </span>
  );
}
