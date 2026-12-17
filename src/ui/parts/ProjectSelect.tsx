import type { Project } from '../../store/types';

/** Active projects, plus "No project" and "Other". Keeps a retired project selected if a line already uses it. */
export function ProjectSelect({ projects, value, onChange, label = 'Project' }: {
  projects: Project[]; value: string; onChange: (v: string) => void; label?: string;
}) {
  const shown = projects.filter((p) => p.active || p.id === value);
  return (
    <select class="field" aria-label={label} value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value)}>
      <option value="">No project</option>
      {shown.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      <option value="other">Other</option>
    </select>
  );
}
