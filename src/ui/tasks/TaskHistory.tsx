import { formatMoment } from '../../lib/dates';
import { changeWords } from '../../lib/tasks';
import type { TaskChange } from '../../store/types';
import { useStore, useToday, useWatch } from '../context';

/** Every change to a task, newest first: who, when, what, and why for an ETA. */
export function TaskHistory({ id }: { id: string }) {
  const store = useStore();
  const today = useToday();
  const changes = useWatch<TaskChange[] | null>((cb) => store.watchTaskChanges(id, cb), [store, id], null);
  return (
    <section class="task-section" aria-label="History">
      <h3>History</h3>
      {changes === null ? <p class="muted small">Loading the history…</p> : changes.length === 0 ? <p class="muted small">No changes recorded yet.</p> : (
        <ol class="task-history">
          {[...changes].reverse().map((c) => {
            const { label, from, to } = changeWords(c, today);
            return (
              <li key={c.id}>
                <div><strong>{label}</strong>: {from === null ? to : `${from} → ${to}`}</div>
                {c.note && <div>Reason: {c.note}</div>}
                <div class="muted small">{c.byName} · {formatMoment(c.at)}</div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
