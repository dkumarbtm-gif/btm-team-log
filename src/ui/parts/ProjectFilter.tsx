import type { Item, Project } from '../../store/types';

export const ALL = '*';

export function matchesProject(filter: string, i: Item): boolean {
  return filter === ALL || (filter === '' ? i.project === null : i.project === filter);
}

export function ProjectFilter({ projects, value, onChange }: { projects: Project[]; value: string; onChange: (v: string) => void }) {
  return (
    <select class="field" aria-label="Project filter" value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value)}>
      <option value={ALL}>All projects</option>
      {projects.map((p) => <option key={p.id} value={p.id}>{p.name}{p.active ? '' : ' (retired)'}</option>)}
      <option value="other">Other</option>
      <option value="">No project</option>
    </select>
  );
}
