import { useRef, useState } from 'preact/hooks';
import { inWindow } from '../../lib/dates';
import { isOpen, type Status } from '../../lib/items';
import { shortDay, TASK_STATUS_LABEL } from '../../lib/tasks';
import { DETAILS_MAX, MSG } from '../../store/checks';
import { TASK_MAX } from '../../store/task-checks';
import type { Priority, Task, TaskPatch, TaskPerson } from '../../store/types';
import { useSession, useStore, useToday } from '../context';
import { Comments } from '../parts/Comments';
import { Field, PersonSelect, TaskStatusSelect } from './fields';
import { PrioritySelect, PriorityTag } from './PriorityTag';
import { TaskDialog } from './TaskDialog';
import { TaskHistory } from './TaskHistory';

type Form = {
  text: string; details: string; priority: Priority; owner: string; target: string; etaReason: string; status: Status; latestUpdate: string;
  blocker: string; dependency: string; waitingOn: string; needsApproval: boolean; approvalFrom: string; resolveBy: string;
};
const formOf = (t: Task): Form => ({
  text: t.text, details: t.details ?? '', priority: t.task.priority, owner: t.owner, target: t.target ?? '', etaReason: '', status: t.status,
  latestUpdate: t.task.latestUpdate ?? '', blocker: t.task.blocker ?? '', dependency: t.task.dependency ?? '',
  waitingOn: t.task.waitingOn ?? '', needsApproval: t.task.approvalFrom !== null, approvalFrom: t.task.approvalFrom ?? '', resolveBy: t.task.resolveBy ?? '',
});

const SAME = ['text', 'details', 'priority', 'owner', 'target', 'status', 'latestUpdate', 'blocker', 'dependency', 'waitingOn', 'resolveBy'] as const;
/** Only what was changed here, so a change someone else made meanwhile stays. */
function patchOf(was: Form, now: Form): TaskPatch {
  const patch: Record<string, unknown> = {};
  for (const k of SAME) if (now[k] !== was[k]) patch[k] = now[k];
  if ('target' in patch) patch.etaReason = now.etaReason;
  const approver = (f: Form) => (f.needsApproval ? f.approvalFrom : null);
  if (approver(now) !== approver(was)) patch.approvalFrom = approver(now);
  return patch as TaskPatch;
}

/**
 * One task: everything about it, what holds it up, its comments and its history. It stays live while open:
 * your changes are kept apart and laid over the task as it is now. `gone`: it left your list meanwhile.
 */
export function TaskPanel({ task, gone, tasks, people, onClose }: { task: Task; gone: boolean; tasks: Task[]; people: TaskPerson[]; onClose: () => void }) {
  const store = useStore();
  const { access } = useSession();
  const today = useToday();
  const was = formOf(task);
  const [edits, setEdits] = useState<Partial<Form>>({});
  const [links, setLinks] = useState<{ add: string[]; drop: string[] }>({ add: [], drop: [] });
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const draft = useRef(false); // a comment typed but not posted
  const form = { ...was, ...edits };
  const set = (p: Partial<Form>) => { setNote(''); setEdits((e) => ({ ...e, ...p })); };
  const without = (ids: string[], id: string) => ids.filter((x) => x !== id);
  const addLink = (id: string) => { setNote(''); setLinks((l) => (l.drop.includes(id) ? { ...l, drop: without(l.drop, id) } : { ...l, add: [...l.add, id] })); };
  const dropLink = (id: string) => { setNote(''); setLinks((l) => (l.add.includes(id) ? { ...l, add: without(l.add, id) } : { ...l, drop: [...l.drop, id] })); };

  const mine = task.owner === access.email;
  // A completed task shows as text until its status changes; the person who has it can do that for 7 days.
  const canReopen = !gone && (task.canManage || (mine && !!task.doneDate && inWindow(task.doneDate, today)));
  const canStatus = !gone && (isOpen(task) ? task.canManage || mine : canReopen);
  const progress = canStatus && (isOpen(task) || form.status !== 'done');
  const manage = progress && task.canManage;
  const patch = patchOf(was, form);
  // A linked task withdrawn while this was open is gone from the list, so it isn't sent.
  const link = links.add.filter((id) => !task.task.dependsOn.includes(id) && tasks.some((t) => t.id === id));
  const unlink = links.drop.filter((id) => task.task.dependsOn.includes(id));
  if (link.length) patch.link = link;
  if (unlink.length) patch.unlink = unlink;
  const dirty = Object.keys(patch).length > 0;

  const run = async (fn: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try { await fn(); } catch (e) { setError((e as Error).message); setBusy(false); return; }
    if (!draft.current) { onClose(); return; }
    setEdits({});
    setLinks({ add: [], drop: [] });
    setNote('Saved. Your comment below isn’t posted yet.');
    setBusy(false);
  };
  const save = (e: Event) => {
    e.preventDefault();
    if (patch.approvalFrom !== undefined && patch.approvalFrom !== null && !patch.approvalFrom.trim()) { setError(MSG.approvalFrom); return; }
    void run(() => store.updateTask(task.id, patch));
  };
  const close = () => {
    if (busy) return;
    const ask = gone ? null : dirty ? 'Close without saving your changes?' : draft.current ? 'Close without posting your comment?' : null;
    if (!ask || window.confirm(ask)) onClose();
  };

  const dependsOn = [...task.task.dependsOn.filter((id) => !unlink.includes(id)), ...link];
  const linked = dependsOn.flatMap((id) => {
    const dep = task.deps.find((d) => d.id === id);
    if (dep) return [dep];
    const t = tasks.find((x) => x.id === id);
    return t ? [{ id, text: t.text, done: !isOpen(t), ownerName: t.ownerName }] : [];
  });
  const linkable = tasks.filter((t) => t.id !== task.id && isOpen(t) && !dependsOn.includes(t.id)).sort((a, b) => a.text.localeCompare(b.text));
  const input = (k: 'text' | 'blocker' | 'dependency' | 'waitingOn' | 'approvalFrom' | 'etaReason', max: number, placeholder?: string) => (
    <input class="field" type="text" autoComplete="off" maxLength={max} placeholder={placeholder} value={form[k]}
      onInput={(e) => set({ [k]: (e.target as HTMLInputElement).value })} />
  );
  const day = (k: 'target' | 'resolveBy') => (
    <input class="field" type="date" value={form[k]} onInput={(e) => set({ [k]: (e.target as HTMLInputElement).value })} />
  );
  const area = (k: 'details' | 'latestUpdate', max: number) => (
    <textarea class="field" rows={2} maxLength={max} value={form[k]} onInput={(e) => set({ [k]: (e.target as HTMLTextAreaElement).value })} />
  );
  const moved = manage && form.target !== was.target && (was.target !== '' || !!task.task.originalEta);

  return (
    <TaskDialog label={task.text} title={task.text} sub={`${task.department ?? 'No department'} · assigned by ${task.assignedByName}`} onClose={close}>
      {gone && <p class="sync-note task-note" role="status">This task isn’t on your list any more. It may have been withdrawn or given to someone else.</p>}
      {!gone && !isOpen(task) && (
        <p class="sync-note task-note">Completed{task.doneDate ? ` on ${shortDay(task.doneDate, today)}` : ''}.{canReopen ? ' Change its status to reopen it.' : ''}</p>
      )}
      <form class="task-form" onSubmit={save}>
        {manage && <Field label="Task" edit wide value={task.text}>{input('text', 160)}</Field>}
        <Field label="Status" edit={canStatus} value={TASK_STATUS_LABEL[task.status]}><TaskStatusSelect value={form.status} onChange={(status) => set({ status })} /></Field>
        <Field label="Priority" edit={manage} value={<PriorityTag priority={task.task.priority} />}><PrioritySelect value={form.priority} onChange={(priority) => set({ priority })} /></Field>
        <Field label="Assigned to" edit={manage} value={task.ownerName}>
          <PersonSelect people={people} value={form.owner} onChange={(owner) => set({ owner })} current={{ email: task.owner, name: task.ownerName }} />
        </Field>
        <Field label="ETA" edit={manage} value={task.target && shortDay(task.target, today)}>{day('target')}</Field>
        {task.task.originalEta && (
          <p class="muted small task-wide task-hint">Originally {shortDay(task.task.originalEta, today)}.{task.task.etaReason ? ` Last changed because: ${task.task.etaReason}` : ''}</p>
        )}
        {moved && <Field label="Why is the ETA changing?" edit wide value="">{input('etaReason', TASK_MAX.etaReason)}</Field>}
        {manage && form.owner !== was.owner && <p class="muted small task-wide task-hint">It moves to their day and Inbox, assigned by you.</p>}
        <Field label="Latest update" edit={progress} wide value={task.task.latestUpdate}>{area('latestUpdate', TASK_MAX.latestUpdate)}</Field>
        <Field label="Details" edit={manage} wide value={task.details}>{area('details', DETAILS_MAX)}</Field>

        <fieldset class="task-holding task-wide">
          <legend>Blockers, dependencies and approvals</legend>
          <Field label="Blocker" edit={progress} wide value={task.task.blocker}>{input('blocker', TASK_MAX.blocker, 'What is stopping it?')}</Field>
          <div class="field-label task-wide">
            Depends on these tasks
            {linked.length > 0 ? (
              <ul class="task-links">
                {linked.map((d) => (
                  <li key={d.id}>
                    <span>{d.text} <span class="muted">({d.ownerName}{d.done ? ', completed' : ''})</span></span>
                    {progress && <button class="link-btn" type="button" aria-label={`Remove ${d.text}`} onClick={() => dropLink(d.id)}>Remove</button>}
                  </li>
                ))}
              </ul>
            ) : <span class="task-fact muted">None</span>}
            {progress && linkable.length > 0 && linked.length < TASK_MAX.links && (
              <select class="field" aria-label="Add a task it depends on" value="" onChange={(e) => {
                const el = e.target as HTMLSelectElement;
                if (el.value) addLink(el.value);
                el.value = '';
              }}>
                <option value="">Add a task…</option>
                {linkable.map((t) => <option key={t.id} value={t.id}>{t.text} ({t.ownerName})</option>)}
              </select>
            )}
          </div>
          <Field label="Other deliverable it depends on" edit={progress} wide value={task.task.dependency}>{input('dependency', TASK_MAX.dependency)}</Field>
          <Field label="Waiting on" edit={progress} value={task.task.waitingOn}>{input('waitingOn', TASK_MAX.waitingOn, 'Person or team')}</Field>
          <Field label="Expected resolution date" edit={progress} value={task.task.resolveBy && shortDay(task.task.resolveBy, today)}>{day('resolveBy')}</Field>
          {progress
            ? <label class="toggle task-approval-toggle"><input type="checkbox" checked={form.needsApproval} onChange={(e) => set({ needsApproval: (e.target as HTMLInputElement).checked })} />Waiting for approval</label>
            : <Field label="Waiting for approval" edit={false} value={task.task.approvalFrom ? 'Yes' : 'No'}>{null}</Field>}
          {(progress ? form.needsApproval : !!task.task.approvalFrom) && (
            <Field label="Approval from" edit={progress} value={task.task.approvalFrom}>{input('approvalFrom', TASK_MAX.approvalFrom, 'Their name')}</Field>
          )}
        </fieldset>

        {error && <p class="form-error task-wide" role="alert">{error}</p>}
        {note && <p class="sync-note task-note task-wide" role="status">{note}</p>}
        {canStatus && (
          <div class="dialog-actions task-wide task-actions">
            {task.canManage && isOpen(task)
              ? <button class="btn btn-danger" type="button" disabled={busy} onClick={() => {
                if (window.confirm('Withdraw this task? Its comments and history go too.')) void run(() => store.withdrawTask(task.id));
              }}>Withdraw task</button>
              : <span />}
            <button class="btn btn-primary" type="submit" disabled={busy || !dirty}>Save changes</button>
          </div>
        )}
      </form>
      <div class="task-section"><h3 aria-hidden="true">Comments</h3><Comments item={task} canWrite={!gone && (task.canManage || mine)} onDraft={(has) => { draft.current = has; }} /></div>
      <TaskHistory id={task.id} />
    </TaskDialog>
  );
}
