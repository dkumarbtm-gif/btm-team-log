import { useState } from 'preact/hooks';
import { formatDay, weekDays } from '../../lib/dates';
import { linesForDay, type Status } from '../../lib/items';
import type { Item, Person } from '../../store/types';
import { plural, useProjects, useSession, useStore, useToday, useWatch } from '../context';
import { WeekSwitcher } from '../my/MyWeek';
import { LoadingCard } from '../parts/LoadingCard';
import { PersonHead } from '../parts/PersonCard';
import { ALL, matchesProject, ProjectFilter } from '../parts/ProjectFilter';
import { href } from '../route';
import { byName } from './TeamToday';

const RANK: Status[] = ['done', 'progress', 'planned', 'waiting'];
const best = (lines: Item[]): Status => RANK.find((s) => lines.some((i) => i.status === s)) ?? 'done';

/** The week grid from pin 2: people down the side, days across. */
export function TeamWeek() {
  const store = useStore();
  const { access, team } = useSession();
  const teamKey = team.map((p) => p.email).join(',');
  const today = useToday();
  const projects = useProjects();
  const [picked, setAnchor] = useState<string | null>(null);
  const anchor = picked ?? today;
  const [filter, setFilter] = useState(ALL);
  const week = weekDays(anchor);
  const peopleOrNull = useWatch<Person[] | null>((cb) => store.watchPeople(cb), [store, teamKey], null);
  const itemsOrNull = useWatch<Item[] | null>((cb) => store.watchDays({ from: week[0], to: week[6] }, cb), [store, week[0], teamKey], null);
  const loading = !peopleOrNull || !itemsOrNull;
  const people = peopleOrNull ?? [];
  const items = itemsOrNull ?? [];

  const shown = items.filter((i) => matchesProject(filter, i, projects));
  const active = people.filter((p) => p.active).sort(byName);
  const cell = (p: Person, d: string) => linesForDay(shown.filter((i) => i.owner === p.email), d);
  const days = week.filter((d, idx) => idx < 5 || active.some((p) => cell(p, d).length > 0));
  const open = (p: Person) => { window.location.hash = href({ name: 'person', email: p.email }); };

  return (
    <>
      <div class="page-head">
        <div>
          <h1 class="page-title">Team week</h1>
          <p class="page-sub">{access.seesAll ? 'What each person logged, day by day' : 'Your team, day by day'}</p>
        </div>
        <div class="toolbar">
          <ProjectFilter projects={projects} value={filter} onChange={setFilter} />
          <WeekSwitcher anchor={anchor} setAnchor={setAnchor} today={today} />
        </div>
      </div>
      {loading ? <LoadingCard /> : <div class="grid-wrap">
        <table class="week-grid">
          <thead>
            <tr>
              <th scope="col">Team member</th>
              {days.map((d) => <th scope="col" key={d} class={d === today ? 'is-today' : undefined}>{formatDay(d)}</th>)}
            </tr>
          </thead>
          <tbody>
            {active.map((p) => (
              <tr key={p.email} onClick={() => open(p)}>
                <th scope="row" class="grid-person"><PersonHead person={p} /></th>
                {days.map((d) => {
                  const lines = cell(p, d);
                  return (
                    <td key={d}>
                      {lines.length
                        ? <div class={`cell cell-${best(lines)}`} title={lines.map((i) => i.text).join('\n')}>
                            <div class="cell-count">{plural(lines.length, 'line')}</div>
                            <div class="cell-text">{lines[0].text}</div>
                          </div>
                        : <div class="cell cell-empty" aria-label="Nothing logged">—</div>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
    </>
  );
}
