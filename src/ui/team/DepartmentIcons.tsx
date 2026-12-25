import { useLayoutEffect, useRef } from 'preact/hooks';
import { departmentsOf, type Attention } from '../../lib/attention';
import { sameDepartment } from '../../lib/tasks';
import type { Person } from '../../store/types';
import { useSession } from '../context';
import { DepartmentIcon } from '../parts/DepartmentIcon';
import { href } from '../route';

/** `current`: the summary that's open (null: everyone's); leave it out on other pages. */
export function DepartmentIcons({ people, attention, current }: { people: Person[]; attention: Attention[]; current?: string | null }) {
  const { access } = useSession();
  const row = useRef<HTMLElement>(null);
  // On a phone the row scrolls sideways: start with the open one in view.
  useLayoutEffect(() => {
    const link = row.current?.querySelector<HTMLElement>('[aria-current]');
    if (link) row.current!.scrollLeft = link.offsetLeft - (row.current!.clientWidth - link.offsetWidth) / 2;
  }, [current, people.length]);
  const departments = departmentsOf(people);
  if (departments.length === 0) return null;
  const inDepartment = (d: string | null) => {
    if (d === null) return attention.length;
    const owners = new Set(people.filter((p) => sameDepartment(p.department, d)).map((p) => p.email));
    return attention.filter((a) => owners.has(a.item.owner)).length;
  };
  return (
    <nav class="dept-strip" aria-label="Team summaries" ref={row}>
      <div class="dept-people">
        {[null, ...departments].map((d) => {
          const name = d ?? (access.seesAll ? 'Everyone' : 'My team');
          const n = inDepartment(d);
          return (
            <a key={d ?? '*'} class="dept-person dept-team" href={href(d === null ? { name: 'department' } : { name: 'department', department: d })}
              aria-label={`${name}, ${n === 0 ? 'on track' : `${n} need${n === 1 ? 's' : ''} attention`}`}
              aria-current={current !== undefined && (d === null ? current === null : sameDepartment(d, current)) ? 'page' : undefined}>
              <DepartmentIcon department={d} />
              <span class="dept-team-name">{name}</span>
              <span class={`dept-team-count${n ? '' : ' dept-team-calm'}`}>{n ? `${n} to look at` : 'On track'}</span>
            </a>
          );
        })}
      </div>
    </nav>
  );
}
