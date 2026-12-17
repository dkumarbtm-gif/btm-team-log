import { useState } from 'preact/hooks';
import type { Project } from '../../store/types';
import { useProjects, useSession, useStore } from '../context';

/** My projects: everyone keeps their own list, picked from when they log a task. */
export function Projects() {
  const store = useStore();
  const { me } = useSession();
  const projects = useProjects().filter((p) => p.owner === me.email);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const run = async (fn: () => Promise<void>) => {
    setError('');
    try { await fn(); } catch (e) { setError((e as Error).message); }
  };
  const add = async (e: Event) => {
    e.preventDefault();
    await run(async () => { await store.addProject(name); setName(''); });
  };

  return (
    <>
      <div class="page-head">
        <div>
          <h1 class="page-title">My projects</h1>
          <p class="page-sub">Your own list: you pick from it when you log a task, or type a new name there. Retired projects stay on old lines.</p>
        </div>
      </div>
      <form class="card" onSubmit={add}>
        <div class="form-grid">
          <input class="field" type="text" aria-label="New project" placeholder="Project name" maxLength={40} style={{ minWidth: '260px' }}
            value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
          <button class="btn btn-primary" type="submit">Add project</button>
        </div>
      </form>
      {error && <p class="form-error" role="alert">{error}</p>}
      <div class="card" style={{ marginTop: '16px' }}>
        <table class="table">
          <thead><tr><th>Project</th><th>Status</th><th><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {projects.map((p) => <ProjectRow key={p.id} project={p} run={run} />)}
          </tbody>
        </table>
      </div>
    </>
  );
}

function ProjectRow({ project, run }: { project: Project; run: (fn: () => Promise<void>) => Promise<void> }) {
  const store = useStore();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(project.name);
  return (
    <tr>
      <td>
        {editing
          ? <form class="toolbar" onSubmit={(e) => { e.preventDefault(); void run(async () => { await store.updateProject(project.id, { name }); setEditing(false); }); }}>
              <input class="field" type="text" aria-label={`New name for ${project.name}`} maxLength={40} value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
              <button class="btn btn-primary btn-small" type="submit">Save</button>
              <button class="btn btn-small" type="button" onClick={() => { setName(project.name); setEditing(false); }}>Cancel</button>
            </form>
          : <strong class={project.active ? undefined : 'muted'}>{project.name}</strong>}
      </td>
      <td>{project.active ? <span class="role">Active</span> : <span class="role role-off">Retired</span>}</td>
      <td>
        <div class="line-actions">
          {!editing && <button class="btn btn-small" onClick={() => setEditing(true)}>Rename</button>}
          <button class="btn btn-small" onClick={() => void run(() => store.updateProject(project.id, { active: !project.active }))}>
            {project.active ? 'Retire' : 'Bring back'}
          </button>
        </div>
      </td>
    </tr>
  );
}
