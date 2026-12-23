import { useState } from 'preact/hooks';
import type { Status } from '../../lib/items';
import { DETAILS_MAX, MSG } from '../../store/checks';
import type { Priority, TaskPerson } from '../../store/types';
import { useSession, useStore } from '../context';
import { Field, PersonSelect, TaskStatusSelect } from './fields';
import { PrioritySelect } from './PriorityTag';
import { TaskDialog } from './TaskDialog';

/** "Add task": for admins, Project Managers and team leaders, to the people they manage. */
export function AddTask({ people, onClose, onAdded }: { people: TaskPerson[]; onClose: () => void; onAdded: (name: string) => void }) {
  const store = useStore();
  const { me } = useSession();
  const [text, setText] = useState('');
  const [to, setTo] = useState('');
  const [priority, setPriority] = useState<Priority>('P3');
  const [target, setTarget] = useState('');
  const [status, setStatus] = useState<Status>('planned');
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    setError('');
    if (!to) { setError(MSG.chooseWho); return; }
    setBusy(true);
    try {
      await store.assignTask({ to, text, project: null, target: target || null, details: details || null, priority, status });
      onAdded(people.find((p) => p.email === to)?.name ?? to);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  const close = () => {
    if (busy) return;
    if ((!text.trim() && !details.trim()) || window.confirm('Close without adding this task?')) onClose();
  };

  return (
    <TaskDialog label="Add a task" title="Add a task" sub={`Assigned by ${me.name}`} onClose={close}>
      <form class="task-form" onSubmit={submit}>
        <Field label="Task" edit wide value={text}>
          <input class="field" type="text" maxLength={160} autoComplete="off" placeholder="One short line: what should they do?" value={text}
            onInput={(e) => setText((e.target as HTMLInputElement).value)} />
        </Field>
        <Field label="Assigned to" edit value={to}><PersonSelect people={people} value={to} onChange={setTo} /></Field>
        <Field label="Priority" edit value={priority}><PrioritySelect value={priority} onChange={setPriority} /></Field>
        <Field label="ETA" edit value={target}>
          <input class="field" type="date" value={target} onInput={(e) => setTarget((e.target as HTMLInputElement).value)} />
        </Field>
        <Field label="Status" edit value={status}><TaskStatusSelect value={status} onChange={setStatus} /></Field>
        <Field label="Details" edit wide value={details}>
          <textarea class="field" rows={3} maxLength={DETAILS_MAX} value={details} onInput={(e) => setDetails((e.target as HTMLTextAreaElement).value)} />
        </Field>
        {error && <p class="form-error task-wide" role="alert">{error}</p>}
        <div class="dialog-actions task-wide"><span /><button class="btn btn-primary" type="submit" disabled={busy}>Add task</button></div>
      </form>
    </TaskDialog>
  );
}
