import { useState } from 'preact/hooks';
import type { Status } from '../../lib/items';
import type { Project } from '../../store/types';
import { useStore } from '../context';
import { ProjectSelect } from './ProjectSelect';
import { StatusSelect } from './StatusSelect';

export function AddLine({ day, projects }: { day: string; projects: Project[] }) {
  const store = useStore();
  const [text, setText] = useState('');
  const [status, setStatus] = useState<Status>('done');
  const [project, setProject] = useState('');
  const [target, setTarget] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await store.addItem({ text, status, project: project || null, date: day, target: status !== 'done' && target ? target : null });
      setText('');
      setStatus('done');
      setTarget('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form class="add card" onSubmit={submit}>
      <div class="add-row">
        <input class="field add-text" type="text" aria-label="New line" maxLength={160} autoComplete="off"
          placeholder="What are you working on? One line, BTM work" value={text}
          onInput={(e) => setText((e.target as HTMLInputElement).value)} />
        <StatusSelect value={status} onChange={setStatus} />
        <ProjectSelect projects={projects} value={project} onChange={setProject} />
        {status !== 'done' && (
          <input class="field" type="date" aria-label="Target date" min={day} value={target}
            onInput={(e) => setTarget((e.target as HTMLInputElement).value)} />
        )}
        <button class="btn btn-primary" type="submit" disabled={busy}>Add</button>
      </div>
      {error ? <p class="form-error" role="alert">{error}</p>
        : <p class="add-hint">One short line about what you’re working on for BTM, not the details. Press Enter to add.</p>}
    </form>
  );
}
