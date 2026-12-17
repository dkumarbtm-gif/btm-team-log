import { formatDay } from '../../lib/dates';
import { useState } from 'preact/hooks';
import { textError, type Status } from '../../lib/items';
import { DETAILS_MAX } from '../../store/checks';
import type { Project } from '../../store/types';
import { useSession, useStore } from '../context';
import { ProjectPicker, projectIdFor } from './ProjectPicker';
import { StatusSelect } from './StatusSelect';

/** The "Log task" box. With `days`, a Day picker chooses which of those days the task is for. */
export function AddLine({ day: fixedDay, days, projects }: { day?: string; days?: string[]; projects: Project[] }) {
  const store = useStore();
  const { me } = useSession();
  const [picked, setPicked] = useState<string | null>(null);
  const day = fixedDay ?? (picked && days?.includes(picked) ? picked : days?.[0] ?? '');
  const [text, setText] = useState('');
  const [status, setStatus] = useState<Status>('done');
  const [project, setProject] = useState('');
  const [target, setTarget] = useState('');
  const [details, setDetails] = useState('');
  const [withDetails, setWithDetails] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      // Check the words first, so a typo doesn't leave a new project behind.
      const wrong = textError(text);
      if (wrong) throw new Error(wrong);
      const projectId = await projectIdFor(store, project);
      await store.addItem({ text, status, project: projectId, date: day, target: status !== 'done' && target ? target : null, details: details || null });
      setText('');
      setStatus('done');
      setTarget('');
      setDetails('');
      setWithDetails(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form class="add card" onSubmit={submit}>
      <div class="add-row">
        {days && (
          <select class="field" aria-label="Day" value={day} onChange={(e) => setPicked((e.target as HTMLSelectElement).value)}>
            {days.map((d) => <option key={d} value={d}>{formatDay(d)}</option>)}
          </select>
        )}
        <input class="field add-text" type="text" aria-label="New task" maxLength={160} autoComplete="off"
          placeholder="What task are you working on? One line, BTM work" value={text}
          onInput={(e) => setText((e.target as HTMLInputElement).value)} />
        <StatusSelect value={status} onChange={setStatus} />
        <ProjectPicker projects={projects} owner={me.email} value={project} onChange={setProject} />
        {status !== 'done' && (
          <input class="field" type="date" aria-label="Target date" min={day} value={target}
            onInput={(e) => setTarget((e.target as HTMLInputElement).value)} />
        )}
        <button class="btn btn-primary" type="submit" disabled={busy}>Log task</button>
      </div>
      {withDetails
        ? <textarea class="field add-details" aria-label="Details" rows={3} maxLength={DETAILS_MAX} placeholder="Details (optional): notes, links, next steps"
            value={details} onInput={(e) => setDetails((e.target as HTMLTextAreaElement).value)} />
        : <button type="button" class="link-btn add-details-toggle" onClick={() => setWithDetails(true)}>Add details</button>}
      {error ? <p class="form-error" role="alert">{error}</p>
        : <p class="add-hint">One short line about the task you’re working on for BTM; put anything longer in Details. Press Enter to log it.</p>}
    </form>
  );
}
