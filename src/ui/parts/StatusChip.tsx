import { STATUS_LABEL, type Status } from '../../lib/items';

export function StatusChip({ status, overdue = false }: { status: Status; overdue?: boolean }) {
  return <span class={`chip chip-${overdue ? 'overdue' : status}`}>{overdue ? 'Overdue' : STATUS_LABEL[status]}</span>;
}
