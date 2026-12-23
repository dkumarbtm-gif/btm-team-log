import { useState } from 'preact/hooks';
import { DETAILS_MAX } from '../../store/checks';
import type { Person, Priority, Project } from '../../store/types';
import { useStore, useToday } from '../context';
import { PrioritySelect } from '../tasks/PriorityTag';
import { ProjectSelect } from './ProjectSelect';

/** "Assign a task" on a person's page: for admins, and for the person's team leader. */
export function AssignTask({ person, projects }: { person: Person; projects: Project[] }) {
  const store = useStore();
  const today = useToday();
  const first = person.name.split(' ')[0];
  const [text, setText] = useState('');
  const [project, setProject] = useState('');
  const [target, setTarget] = useState('');
  const [priority, setPriority] = useState<Priority>('P3');
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    setError('');
    setSent('');
    setBusy(true);
    try {
      await store.assignTask({ to: person.email, text, project: project || null, target: target || null, details: details || null, priority });
      setText('');
      setPriority('P3');
      setTarget('');
      setDetails('');
      setSent(`Assigned to ${first}. It’s in their day now, marked as from you.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section class="add card assign" aria-label={`Assign a task to ${person.name}`}>
      <h2 class="assign-title">Assign a task to {first}</h2>
      <form class="add-row" onSubmit={submit}>
        <input class="field add-text" type="text" aria-label={`Task for ${person.name}`} maxLength={160} autoComplete="off"
          placeholder="One short line: what should they do?" value={text}
          onInput={(e) => setText((e.target as HTMLInputElement).value)} />
        <ProjectSelect projects={projects} owner={person.email} value={project} onChange={setProject} />
        <PrioritySelect label="Priority" value={priority} onChange={setPriority} />
        <input class="field" type="date" aria-label="Due date" min={today} value={target}
          onInput={(e) => setTarget((e.target as HTMLInputElement).value)} />
        <button class="btn btn-primary" type="submit" disabled={busy}>Assign task</button>
        <textarea class="field add-details" aria-label="Details" rows={2} maxLength={DETAILS_MAX} placeholder="Details (optional)"
          value={details} onInput={(e) => setDetails((e.target as HTMLTextAreaElement).value)} />
      </form>
      {error ? <p class="form-error" role="alert">{error}</p>
        : <p class="add-hint">{sent || `It goes into ${first}’s day as Planned. ${first} can update its status; you can change or withdraw it until it’s done.`}</p>}
    </section>
  );
}
