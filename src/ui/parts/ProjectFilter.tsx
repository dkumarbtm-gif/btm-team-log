import type { Item, Project } from '../../store/types';

export const ALL = '*';
const OTHER = 'other';
const NONE = '';

/**
 * Everyone keeps their own projects, so team pages filter by project name: "Website" matches every
 * person's project called Website.
 */
export function matchesProject(filter: string, i: Item, projects: Project[]): boolean {
  if (filter === ALL) return true;
  if (filter === NONE) return i.project === null;
  if (filter === OTHER) return i.project === OTHER;
  const name = projects.find((p) => p.id === i.project)?.name;
  return name !== undefined && name.toLowerCase() === filter.toLowerCase();
}

export function ProjectFilter({ projects, value, onChange }: { projects: Project[]; value: string; onChange: (v: string) => void }) {
  const names = [...new Map(projects.map((p) => [p.name.toLowerCase(), p.name])).values()].sort((a, b) => a.localeCompare(b));
  return (
    <select class="field" aria-label="Project filter" value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value)}>
      <option value={ALL}>All projects</option>
      {names.map((n) => <option key={n} value={n}>{n}</option>)}
      <option value={OTHER}>Other</option>
      <option value={NONE}>No project</option>
    </select>
  );
}
