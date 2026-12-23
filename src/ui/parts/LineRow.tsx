import { useState } from 'preact/hooks';
import { canComment, canManageAssigned, isAssigned } from '../../lib/collab';
import { daysBetween, formatDay } from '../../lib/dates';
import { canChangeStatus, canDelete, canEditFully, daysOpen, isOpen, isOverdue, textError, type Status } from '../../lib/items';
import type { Item, Project } from '../../store/types';
import { plural, projectLabel, useSession, useStore } from '../context';
import { DETAILS_MAX, ETA_REASON_MAX } from '../../store/checks';
import { href } from '../route';
import { PriorityTag } from '../tasks/PriorityTag';
import { Comments } from './Comments';
import { ProjectPicker, projectIdFor, projectNameOf } from './ProjectPicker';
import { ProjectSelect } from './ProjectSelect';
import { StatusChip } from './StatusChip';
import { StatusSelect } from './StatusSelect';

/** How a line can be edited: your own, your own assigned task (status only), or someone's task you manage. */
type EditMode = 'own' | 'status' | 'manage';

/**
 * One log line. `editable` only for the signed-in person's own lines. Tasks someone assigned show who
 * from; admins and the person's team leader can edit or withdraw an open one wherever it's shown.
 */
export function LineRow({ item, today, editable, projects, showDate = false }: {
  item: Item; today: string; editable: boolean; projects: Project[]; showDate?: boolean;
}) {
  const store = useStore();
  const { access, team } = useSession();
  const [editing, setEditing] = useState(false);
  const [talking, setTalking] = useState(false);
  const [reading, setReading] = useState(false);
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
  const assigned = isAssigned(item);
  const own = editable && item.owner === access.email;
  const manage = !own && canManageAssigned(access, team, item);
  const mode: EditMode = own ? (assigned ? 'status' : 'own') : 'manage';
  // Directors only read: no Comment button on a line nobody has commented on yet.
  const talk = item.commentCount > 0 || canComment(access, team, item.owner);

  if (editing) return <li class="line"><EditLine item={item} today={today} projects={projects} mode={mode} onDone={() => setEditing(false)} /></li>;

  return (
    <li class="line">
      <div>
        <div class="line-text">{item.text}</div>
        <div class="line-meta">
          {assigned && <span class="tag tag-from">From {item.assignedByName}</span>}
          {item.task && <PriorityTag priority={item.task.priority} />}
          {project && <span class="tag">{project}</span>}
          {showDate && <span>{formatDay(item.date)}</span>}
          {open && item.date < today && <span>Open {plural(daysOpen(item, today), 'day')}, since {formatDay(item.date)}</span>}
          {!open && item.doneDate && item.doneDate !== item.date && <span>Started {formatDay(item.date)}</span>}
          {open && item.target && (overdue
            ? <span class="line-late">Was due {formatDay(item.target)} ({plural(daysBetween(item.target, today), 'day')} late)</span>
            : <span>Due {formatDay(item.target)}</span>)}
          {assigned && <a class="link-btn" href={href({ name: 'tasks', id: item.id })}>Open task</a>}
          {item.details && (
            <button class="link-btn" aria-expanded={reading} onClick={() => setReading(!reading)}>Details</button>
          )}
          {talk && (
            <button class="link-btn" aria-expanded={talking} onClick={() => setTalking(!talking)}>
              {item.commentCount ? plural(item.commentCount, 'comment') : 'Comment'}
            </button>
          )}
        </div>
        {reading && item.details && <p class="line-details">{item.details}</p>}
        {error && <p class="form-error" role="alert">{error}</p>}
      </div>
      <div class="line-side">
        <StatusChip status={item.status} overdue={overdue} />
        {own && (
          <div class="line-actions">
            {open && statusOk && <button class="btn btn-small" onClick={() => run(() => store.updateItem(item.id, { status: 'done' }))}>Mark done</button>}
            {(assigned ? statusOk : full || (open && statusOk)) && <button class="btn btn-small" onClick={() => setEditing(true)}>Edit</button>}
            {!assigned && canDelete(item, today) && (
              <button class="btn btn-small btn-danger" onClick={() => {
                if (window.confirm('Delete this line?')) void run(() => store.deleteItem(item.id));
              }}>Delete</button>
            )}
          </div>
        )}
        {manage && (
          <div class="line-actions">
            <button class="btn btn-small" onClick={() => setEditing(true)}>Edit</button>
            <button class="btn btn-small btn-danger" onClick={() => {
              if (window.confirm('Withdraw this task? Its comments go too.')) void run(() => store.deleteItem(item.id));
            }}>Withdraw</button>
          </div>
        )}
      </div>
      {talking && <div class="line-comments"><Comments item={item} /></div>}
    </li>
  );
}

function EditLine({ item, today, projects, mode, onDone }: { item: Item; today: string; projects: Project[]; mode: EditMode; onDone: () => void }) {
  const store = useStore();
  const [was] = useState(() => ({ ...item })); // a copy, as it was when Edit was opened
  // Your own line: everything in the 7-day window, status and target after it. Your assigned task:
  // status only. A task you manage: its words, project and due date.
  const words = mode === 'manage' || (mode === 'own' && canEditFully(item, today));
  const [text, setText] = useState(item.text);
  const [status, setStatus] = useState<Status>(item.status);
  const [project, setProject] = useState(item.project ?? '');
  // Your own line: the project by name (type a new one to add it to your projects).
  const [projectName, setProjectName] = useState(projectNameOf(projects, item.project));
  const [projectTouched, setProjectTouched] = useState(false);
  const [details, setDetails] = useState(item.details ?? '');
  const [target, setTarget] = useState(item.target ?? '');
  // Moving a task's due date needs a reason, kept in its history.
  const [reason, setReason] = useState('');
  const newTarget = target !== (was.target ?? '');
  const moved = mode === 'manage' && newTarget && target !== (item.target ?? '') && (item.target !== null || !!item.task?.originalEta);
  const [error, setError] = useState('');

  const save = async (e: Event) => {
    e.preventDefault();
    setError('');
    try {
      // A project box left alone keeps the line's project as it is.
      let ownProject = item.project;
      if (mode === 'own' && words && projectTouched) {
        // Check the words first, so a refused edit doesn't leave a new project behind.
        const wrong = textError(text);
        if (wrong) throw new Error(wrong);
        ownProject = await projectIdFor(store, projectName, item.project, projects);
      }
      await store.updateItem(item.id,
        // Several people can manage a task: only what was changed here, so nobody else's change is undone.
        mode === 'manage' ? {
          ...(text !== was.text ? { text } : {}), ...(project !== (was.project ?? '') ? { project: project || null } : {}),
          ...(newTarget ? { target: target || null } : {}), ...(details !== (was.details ?? '') ? { details } : {}), ...(moved ? { etaReason: reason } : {}),
        }
          : mode === 'status' ? { status }
            : words ? { text, status, project: ownProject, target: target || null, details }
              : { status, target: target || null });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const note = mode === 'status' ? 'assigned to you: only the status can change'
    : 'older than 7 days: only status and target date can change';
  return (
    <form class="line-edit" onSubmit={save} style={{ gridColumn: '1 / -1' }}>
      {words
        ? <input class="field" type="text" aria-label="Line text" value={text} maxLength={160} onInput={(e) => setText((e.target as HTMLInputElement).value)} />
        : <span class="line-text" style={{ flex: '1 1 260px' }}>{item.text} <span class="muted small">({note})</span></span>}
      {mode !== 'manage' && <StatusSelect value={status} onChange={setStatus} />}
      {words && mode === 'manage' && <ProjectSelect projects={projects} owner={item.owner} value={project} onChange={setProject} />}
      {words && mode === 'own' && <ProjectPicker projects={projects} owner={item.owner} value={projectName} onChange={(n) => { setProjectName(n); setProjectTouched(true); }} />}
      {mode !== 'status' && status !== 'done' && (
        <input class="field" type="date" aria-label={mode === 'manage' ? 'Due date' : 'Target date'} value={target}
          onInput={(e) => setTarget((e.target as HTMLInputElement).value)} />
      )}
      {moved && (
        <input class="field" type="text" aria-label="Why is the due date changing?" placeholder="Why is the due date changing?" maxLength={ETA_REASON_MAX} value={reason}
          onInput={(e) => setReason((e.target as HTMLInputElement).value)} style={{ flexBasis: '100%' }} />
      )}
      {words && (
        <textarea class="field add-details" aria-label="Details" rows={3} maxLength={DETAILS_MAX} placeholder="Details (optional)"
          value={details} onInput={(e) => setDetails((e.target as HTMLTextAreaElement).value)} style={{ flexBasis: '100%' }} />
      )}
      <button class="btn btn-primary btn-small" type="submit">Save</button>
      <button class="btn btn-small" type="button" onClick={onDone}>Cancel</button>
      {error && <p class="form-error" role="alert" style={{ flexBasis: '100%' }}>{error}</p>}
    </form>
  );
}
