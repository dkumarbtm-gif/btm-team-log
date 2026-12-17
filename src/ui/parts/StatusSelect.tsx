import { STATUS_LABEL, STATUSES, type Status } from '../../lib/items';

export function StatusSelect({ value, onChange }: { value: Status; onChange: (s: Status) => void }) {
  return (
    <select class="field" aria-label="Status" value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value as Status)}>
      {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
    </select>
  );
}
