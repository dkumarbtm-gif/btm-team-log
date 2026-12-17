import { useState } from 'preact/hooks';
import { daysBetween, formatDay } from '../../lib/dates';
import { canChangeStatus, canDelete, canEditFully, daysOpen, isOpen, isOverdue, type Status } from '../../lib/items';
import type { Item, Project } from '../../store/types';
import { plural, projectLabel, useStore } from '../context';
import { ProjectSelect } from './ProjectSelect';
import { StatusChip } from './StatusChip';
import { StatusSelect } from './StatusSelect';

/** One log line. `editable` only for the signed-in person's own lines. */
export function LineRow({ item, today, editable, projects, showDate = false }: {
  item: Item; today: string; editable: boolean; projects: Project[]; showDate?: boolean;
}) {
  const store = useStore();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn: () => Promise<void>) => {
    setError('');
    try { await fn(); } catch (e) { setError((e as Error).message); }
  };
  const open = isOpen(item);
  const overdue = isOverdue(item, today);
  const full = canEditFully(item, today);
  const statusOk = canChangeStatus(item, today);
  const project = projectLabel(projects, item.project);

  if (editing) return <li class="line"><EditLine item={item} today={today} projects={projects} onDone={() => setEditing(false)} /></li>;

  return (
    <li class="line">
      <div>
        <div class="line-text">{item.text}</div>
        <div class="line-meta">
          {project && <span class="tag">{project}</span>}
          {showDate && <span>{formatDay(item.date)}</span>}
          {open && item.date < today && <span>Open {plural(daysOpen(item, today), 'day')}, since {formatDay(item.date)}</span>}
          {!open && item.doneDate && item.doneDate !== item.date && <span>Started {formatDay(item.date)}</span>}
          {open && item.target && (overdue
            ? <span class="line-late">Was due {formatDay(item.target)} ({plural(daysBetween(item.target, today), 'day')} late)</span>
            : <span>Due {formatDay(item.target)}</span>)}
        </div>
        {error && <p class="form-error" role="alert">{error}</p>}
      </div>
      <div class="line-side">
        <StatusChip status={item.status} overdue={overdue} />
        {editable && (
          <div class="line-actions">
            {open && statusOk && <button class="btn btn-small" onClick={() => run(() => store.updateItem(item.id, { status: 'done' }))}>Mark done</button>}
            {(full || (open && statusOk)) && <button class="btn btn-small" onClick={() => setEditing(true)}>Edit</button>}
            {canDelete(item, today) && (
              <button class="btn btn-small btn-danger" onClick={() => {
                if (window.confirm('Delete this line?')) void run(() => store.deleteItem(item.id));
              }}>Delete</button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

function EditLine({ item, today, projects, onDone }: { item: Item; today: string; projects: Project[]; onDone: () => void }) {
  const store = useStore();
  const full = canEditFully(item, today);
  const [text, setText] = useState(item.text);
  const [status, setStatus] = useState<Status>(item.status);
  const [project, setProject] = useState(item.project ?? '');
  const [target, setTarget] = useState(item.target ?? '');
  const [error, setError] = useState('');

  const save = async (e: Event) => {
    e.preventDefault();
    setError('');
    try {
      await store.updateItem(item.id, full
        ? { text, status, project: project || null, target: target || null }
        : { status, target: target || null });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <form class="line-edit" onSubmit={save} style={{ gridColumn: '1 / -1' }}>
      {full
        ? <input class="field" type="text" aria-label="Line text" value={text} maxLength={160} onInput={(e) => setText((e.target as HTMLInputElement).value)} />
        : <span class="line-text" style={{ flex: '1 1 260px' }}>{item.text} <span class="muted small">(older than 7 days: only status and target date can change)</span></span>}
      <StatusSelect value={status} onChange={setStatus} />
      {full && <ProjectSelect projects={projects} value={project} onChange={setProject} />}
      {status !== 'done' && (
        <input class="field" type="date" aria-label="Target date" value={target} onInput={(e) => setTarget((e.target as HTMLInputElement).value)} />
      )}
      <button class="btn btn-primary btn-small" type="submit">Save</button>
      <button class="btn btn-small" type="button" onClick={onDone}>Cancel</button>
      {error && <p class="form-error" role="alert" style={{ flexBasis: '100%' }}>{error}</p>}
    </form>
  );
}
