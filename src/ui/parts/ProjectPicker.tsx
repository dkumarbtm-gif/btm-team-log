import { useId } from 'preact/hooks';
import type { Project, Store } from '../../store/types';

/**
 * Your project for a line: type to pick one of your own projects, or type a new name. The name is
 * turned into a project when the line is saved (see `projectIdFor`).
 */
export function ProjectPicker({ projects, owner, value, onChange }: {
  projects: Project[]; owner: string; value: string; onChange: (name: string) => void;
}) {
  const id = useId();
  const mine = projects.filter((p) => p.owner === owner && p.active).sort((a, b) => a.order - b.order);
  return (
    <>
      <input class="field field-project" type="text" list={id} aria-label="Project" placeholder="Project (optional)" maxLength={40}
        autoComplete="off" value={value} onInput={(e) => onChange((e.target as HTMLInputElement).value)} />
      <datalist id={id}>{mine.map((p) => <option key={p.id} value={p.name} />)}</datalist>
    </>
  );
}

/**
 * The project id for a typed name: none when empty; the line's current project when the name is still its
 * name (so a retired project or the old "Other" stays as it is); otherwise yours, added if new.
 */
export async function projectIdFor(store: Store, name: string, current: string | null = null, projects: Project[] = []): Promise<string | null> {
  const n = name.trim();
  if (!n) return null;
  if (current && n.toLowerCase() === projectNameOf(projects, current).toLowerCase()) return current;
  return store.addProject(n);
}

/** The name to show in the picker for a line's project. */
export function projectNameOf(projects: Project[], id: string | null): string {
  if (!id) return '';
  if (id === 'other') return 'Other';
  return projects.find((p) => p.id === id)?.name ?? '';
}
