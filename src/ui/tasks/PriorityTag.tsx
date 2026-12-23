import { PRIORITIES, PRIORITY_LABEL } from '../../lib/tasks';
import type { Priority } from '../../store/types';

export const PriorityTag = ({ priority }: { priority: Priority }) => <span class={`priority priority-${priority.toLowerCase()}`}>{priority} {PRIORITY_LABEL[priority]}</span>;

export function PrioritySelect({ value, onChange, label }: { value: Priority; onChange: (p: Priority) => void; label?: string }) {
  return (
    <select class="field" aria-label={label} value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value as Priority)}>
      {PRIORITIES.map((p) => <option key={p} value={p}>{p} {PRIORITY_LABEL[p]}</option>)}
    </select>
  );
}
