import { isOverdue } from '../../lib/items';
import type { Item, Person } from '../../store/types';
import { plural, useProjects, useSession, useStore, useToday, useWatch } from '../context';
import { LineRow } from '../parts/LineRow';
import { LoadingCard } from '../parts/LoadingCard';
import { Section } from '../parts/Section';
import { href } from '../route';

export function Overdue() {
  const store = useStore();
  const { access, team } = useSession();
  const teamKey = team.map((p) => p.email).join(',');
  const today = useToday();
  const projects = useProjects();
  const people = useWatch<Person[] | null>((cb) => store.watchPeople(cb), [store, teamKey], null);
  const open = useWatch<Item[] | null>((cb) => store.watchOpen({}, cb), [store, teamKey], null);
  if (!people || !open) return <><div class="page-head"><h1 class="page-title">Overdue</h1></div><LoadingCard /></>;

  const active = new Map(people.filter((p) => p.active).map((p) => [p.email, p]));
  const late = open.filter((i) => active.has(i.owner) && isOverdue(i, today)).sort((a, b) => a.target!.localeCompare(b.target!));
  const groups: Array<{ person: Person; lines: Item[] }> = [];
  for (const i of late) {
    const g = groups.find((x) => x.person.email === i.owner);
    if (g) g.lines.push(i); else groups.push({ person: active.get(i.owner)!, lines: [i] });
  }

  return (
    <>
      <div class="page-head">
        <div>
          <h1 class="page-title">Overdue</h1>
          <p class="page-sub">{access.seesAll ? '' : 'Your team · '}{late.length ? `${plural(late.length, 'line')} past the target date, oldest first` : 'Lines past their target date'}</p>
        </div>
      </div>
      {groups.length === 0 && <div class="card empty">Nothing overdue.</div>}
      {groups.map(({ person, lines }) => (
        <Section key={person.email} title={person.name} count={lines.length}
          actions={<a class="small" href={href({ name: 'person', email: person.email })}>Open their log</a>}>
          <ul class="lines">{lines.map((i) => <LineRow key={i.id} item={i} today={today} editable={false} projects={projects} />)}</ul>
        </Section>
      ))}
    </>
  );
}
