import type { Project } from '../../store/types';

/**
 * `owner`'s active projects (everyone keeps their own), plus "No project". Keeps a retired project, or
 * the old "Other", selected if a line already uses it.
 */
export function ProjectSelect({ projects, owner, value, onChange, label = 'Project' }: {
  projects: Project[]; owner: string; value: string; onChange: (v: string) => void; label?: string;
}) {
  const shown = projects.filter((p) => p.owner === owner && (p.active || p.id === value));
  return (
    <select class="field" aria-label={label} value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value)}>
      <option value="">No project</option>
      {shown.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      {value === 'other' && <option value="other">Other</option>}
    </select>
  );
}
