import { sameDepartment } from '../../lib/tasks';
import type { Person } from '../../store/types';
import { useSession, useStore, useWatch } from '../context';
import { Avatar } from '../parts/Avatar';
import { DepartmentIcon } from '../parts/DepartmentIcon';
import { href } from '../route';
import { byName } from './TeamToday';

/**
 * Quick access to the people in this person's department whom you can see (pin 220043131792638566:
 * a row of round photos with name and title), after an icon that opens the whole team's summary. For viewers who see more than themselves: Directors,
 * admins, the owner and team leaders.
 */
export function DepartmentStrip({ person }: { person: Person }) {
  const store = useStore();
  const { access, team } = useSession();
  const seesOthers = access.seesAll || team.length > 0;
  const teamKey = team.map((p) => p.email).join(',');
  const people = useWatch<Person[] | null>((cb) => (seesOthers ? store.watchPeople(cb) : (cb([]), () => {})), [store, seesOthers, teamKey], null);
  if (!seesOthers || !person.department || !people) return null;
  const same = people.filter((p) => p.email === person.email || (p.active && sameDepartment(p.department, person.department))).sort(byName);
  return (
    <nav class="dept-strip" aria-label={`People in ${person.department}`}>
      <div class="dept-people">
        <a class="dept-person dept-team dept-team-first" href={href({ name: 'department', department: person.department })}>
          <DepartmentIcon department={person.department} />
          <span class="dept-team-name">{person.department}</span>
          <span class="dept-person-title">Whole team</span>
        </a>
        {same.map((p) => (
          <a key={p.email} class="dept-person" href={href({ name: 'person', email: p.email })}
            aria-current={p.email === person.email ? 'page' : undefined}>
            <Avatar person={p} size={44} />
            <span class="dept-person-name">{p.name}</span>
            {p.title && <span class="dept-person-title">{p.title}</span>}
          </a>
        ))}
      </div>
    </nav>
  );
}
