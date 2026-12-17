import { useState } from 'preact/hooks';
import { formatDay } from '../../lib/dates';
import { linesForDay } from '../../lib/items';
import type { Item, Person } from '../../store/types';
import { useProjects, useSession, useStore, useToday, useWatch } from '../context';
import { Avatar } from '../parts/Avatar';
import { LoadingCard } from '../parts/LoadingCard';
import { PersonCard } from '../parts/PersonCard';
import { ALL, matchesProject, ProjectFilter } from '../parts/ProjectFilter';
import { href } from '../route';

export const byName = (a: Person, b: Person) => a.name.localeCompare(b.name);

export function TeamToday() {
  const store = useStore();
  const { access, team } = useSession();
  const teamKey = team.map((p) => p.email).join(',');
  const today = useToday();
  const projects = useProjects();
  const people = useWatch<Person[] | null>((cb) => store.watchPeople(cb), [store, teamKey], null);
  const items = useWatch<Item[] | null>((cb) => store.watchDays({ from: today, to: today }, cb), [store, today, teamKey], null);
  const open = useWatch<Item[] | null>((cb) => store.watchOpen({}, cb), [store, teamKey], null);
  const [filter, setFilter] = useState(ALL);
  if (!people || !items || !open) return <><div class="page-head"><h1 class="page-title">Team today</h1></div><LoadingCard /></>;

  const active = people.filter((p) => p.active).sort(byName);
  const switchedOff = people.filter((p) => !p.active).sort(byName);
  const logged = active
    .map((p) => ({ person: p, lines: linesForDay(items.filter((i) => i.owner === p.email), today) }))
    .filter((x) => x.lines.length > 0);
  const notLogged = active.filter((p) => !logged.some((x) => x.person.email === p.email));
  const cards = logged.map((x) => ({ ...x, lines: x.lines.filter((i) => matchesProject(filter, i, projects)) })).filter((x) => x.lines.length > 0);

  return (
    <>
      <div class="page-head">
        <div>
          <h1 class="page-title">Team today</h1>
          <p class="page-sub">{access.seesAll ? '' : 'Your team · '}{formatDay(today)} · {logged.length} of {active.length} have logged</p>
        </div>
        <ProjectFilter projects={projects} value={filter} onChange={setFilter} />
      </div>
      {cards.length > 0
        ? <div class="cards-grid">{cards.map(({ person, lines }) => (
            <PersonCard key={person.email} person={person} lines={lines} today={today} projects={projects}
              openCount={open.filter((i) => i.owner === person.email).length} />
          ))}</div>
        : <div class="card empty">{logged.length ? 'No lines for this project today.' : 'Nobody has logged anything yet today.'}</div>}
      {notLogged.length > 0 && (
        <section aria-label="Not logged yet">
          <h2 class="section-title">Not logged yet <span class="count">{notLogged.length}</span></h2>
          <div class="not-logged">
            {notLogged.map((p) => (
              <a key={p.email} class="pill" href={href({ name: 'person', email: p.email })}>
                <Avatar person={p} size={26} />{p.name}
              </a>
            ))}
          </div>
        </section>
      )}
      {switchedOff.length > 0 && (
        <section aria-label="Switched off">
          <h2 class="section-title">Switched off <span class="count">{switchedOff.length}</span></h2>
          <div class="not-logged">
            {switchedOff.map((p) => (
              <a key={p.email} class="pill" href={href({ name: 'person', email: p.email })}>
                <Avatar person={p} size={26} />{p.name}
              </a>
            ))}
          </div>
          <p class="note" style={{ marginTop: '8px' }}>They can’t sign in. Their history stays here for Directors and admins.</p>
        </section>
      )}
    </>
  );
}
