import type { ComponentChildren } from 'preact';
import type { Status } from '../../lib/items';
import { TASK_STATUS_LABEL, TASK_STATUSES } from '../../lib/tasks';
import type { TaskPerson } from '../../store/types';

/** A labelled box to fill in or, when this person can't change it, its label and value as text. */
export function Field({ label, edit, value, wide = false, children }: {
  label: string; edit: boolean; value: ComponentChildren; wide?: boolean; children: ComponentChildren;
}) {
  const cls = `field-label${wide ? ' task-wide' : ''}`;
  return edit
    ? <label class={cls}>{label}{children}</label>
    : <div class={cls}>{label}<span class="task-fact">{value || <span class="muted">None</span>}</span></div>;
}

export function TaskStatusSelect({ value, onChange }: { value: Status; onChange: (s: Status) => void }) {
  return (
    <select class="field" value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value as Status)}>
      {TASK_STATUSES.map((s) => <option key={s} value={s}>{TASK_STATUS_LABEL[s]}</option>)}
    </select>
  );
}

/** Who has the task. `current` stays listed even if they can't be given new tasks now. */
export function PersonSelect({ people, value, onChange, current }: {
  people: TaskPerson[]; value: string; onChange: (email: string) => void; current?: { email: string; name: string };
}) {
  const sorted = [...people].sort((a, b) => a.name.localeCompare(b.name));
  const missing = current && !people.some((p) => p.email === current.email);
  return (
    <select class="field" value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value)}>
      {!current && <option value="">Choose a person</option>}
      {missing && <option value={current.email}>{current.name}</option>}
      {sorted.map((p) => <option key={p.email} value={p.email}>{p.name}</option>)}
    </select>
  );
}
