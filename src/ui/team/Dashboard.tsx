import { useRef, useState } from 'preact/hooks';
import { needsAttention } from '../../lib/attention';
import { addDays, formatDay, weekDays } from '../../lib/dates';
import { isOverdue, linesForDay } from '../../lib/items';
import { summarize } from '../../lib/summary';
import { COMPLETED_DAYS } from '../../lib/tasks';
import type { Item, Person, Task } from '../../store/types';
import { useSession, useStore, useToday, useWatch } from '../context';
import { introVideo } from '../../lib/intro-video';
import { Avatar } from '../parts/Avatar';
import { LoadingCard } from '../parts/LoadingCard';
import { href } from '../route';
import { DepartmentIcons } from './DepartmentIcons';
import { byName } from './TeamToday';
import { VideoDialog } from '../parts/VideoDialog';

const ALL = '*';
const NONE = '';
type Status = 'logged' | 'not-yet' | 'overdue' | 'off';
const STATUS_LABEL: Record<Status, string> = { logged: 'Logged today', 'not-yet': 'Not logged yet', overdue: 'Overdue work', off: 'Switched off' };

/**
 * Everyone at a glance (pins 1125055550701425432 and 991495674222979859): an icon per department that opens
 * its summary, today's numbers, department chips, and a card per person with today's state and this week's progress. Directors, admins and the
 * owner see everyone; a team leader sees their team.
 */
export function Dashboard() {
  const store = useStore();
  const { access, team } = useSession();
  const teamKey = team.map((p) => p.email).join(',');
  const today = useToday();
  const days = weekDays(today);
  const people = useWatch<Person[] | null>((cb) => store.watchPeople(cb), [store, teamKey], null);
  const week = useWatch<Item[] | null>((cb) => store.watchDays({ from: days[0], to: today }, cb), [store, days[0], today, teamKey], null);
  const open = useWatch<Item[] | null>((cb) => store.watchOpen({}, cb), [store, teamKey], null);
  const doneFrom = addDays(today, -COMPLETED_DAYS);
  const tasks = useWatch<Task[] | null>((cb) => store.watchTasks(doneFrom, cb), [store, doneFrom, teamKey], null);
  const [dept, setDept] = useState(ALL);
  const [watching, setWatching] = useState(false);
  const watchButton = useRef<HTMLButtonElement>(null);
  // The intro video is for Directors, admins and the owner; team leaders and members don't get the button.
  const video = access.seesAll ? introVideo() : null;
  const head = (
    <>
      <div class="page-head">
        <div>
          <h1 class="page-title">Dashboard</h1>
          <p class="page-sub">{access.seesAll ? 'Everyone' : 'Your team'} · {formatDay(today)} · India time</p>
        </div>
        {video && <button class="btn btn-primary" type="button" ref={watchButton} onClick={() => setWatching(true)}><span aria-hidden="true">▶ </span>Watch how it works</button>}
      </div>
      {watching && video && <VideoDialog video={video} onClose={() => setWatching(false)} returnFocusTo={() => watchButton.current} />}
    </>
  );
  if (!people || !week || !open || !tasks) return <>{head}<LoadingCard /></>;

  const rows = people.map((p) => {
    const mine = week.filter((i) => i.owner === p.email);
    const theirOpen = open.filter((i) => i.owner === p.email);
    const s = summarize(mine, theirOpen, days, today);
    const logged = linesForDay(mine, today).length > 0;
    const overdue = theirOpen.filter((i) => isOverdue(i, today)).length;
    const status: Status = !p.active ? 'off' : overdue > 0 ? 'overdue' : logged ? 'logged' : 'not-yet';
    return { p, logged, overdue, status, daysLogged: s.daysLogged, doneToday: mine.filter((i) => i.doneDate === today).length };
  });
  const active = rows.filter((r) => r.p.active);
  const attention = needsAttention(open, tasks, new Set(active.map((r) => r.p.email)), today);
  const departments = [...new Set(people.map((p) => p.department).filter((d): d is string => !!d))].sort((a, b) => a.localeCompare(b));
  const anyWithout = people.some((p) => !p.department);
  const shown = rows
    .filter((r) => dept === ALL || (r.p.department ?? NONE) === dept)
    .sort((a, b) => Number(b.p.active) - Number(a.p.active) || byName(a.p, b.p));
  const numbers: Array<[string, number]> = [
    ['On the team', active.length],
    ['Logged today', active.filter((r) => r.logged).length],
    ['Not logged yet', active.filter((r) => !r.logged).length],
    ['With overdue work', active.filter((r) => r.overdue > 0).length],
  ];

  return (
    <>
      {head}
      <DepartmentIcons people={people} attention={attention} />
      <div class="dash-numbers">
        {numbers.map(([label, n]) => (
          <div key={label} class="dash-number" role="group" aria-label={label}>
            <span class="dash-number-value">{n}</span>
            <span class="dash-number-label">{label}</span>
          </div>
        ))}
      </div>
      <div class="seg dash-chips" role="group" aria-label="Department">
        <button type="button" aria-pressed={dept === ALL} onClick={() => setDept(ALL)}>All</button>
        {departments.map((d) => <button key={d} type="button" aria-pressed={dept === d} onClick={() => setDept(d)}>{d}</button>)}
        {anyWithout && <button type="button" aria-pressed={dept === NONE} onClick={() => setDept(NONE)}>No department</button>}
      </div>
      <section class="dash-grid" aria-label="People">
        {shown.map(({ p, status, daysLogged, doneToday }) => (
          <a key={p.email} class={`dash-card${p.active ? '' : ' dash-card-off'}`} href={href({ name: 'person', email: p.email })}>
            <div class="dash-card-head">
              <Avatar person={p} size={48} />
              <div>
                <div class="dash-card-name">{p.name}</div>
                {p.title && <div class="dash-card-title">{p.title}</div>}
              </div>
            </div>
            <div class="dash-card-tags">
              {p.department && <span class="tag">{p.department}</span>}
              <span class={`dash-status dash-status-${status}`}>{STATUS_LABEL[status]}</span>
            </div>
            <div class="dash-card-stats">
              <span>Done today: {doneToday}</span>
              <span class="muted">{daysLogged} of 5 days this week</span>
            </div>
            <div class="dash-bar" role="meter" aria-label={`Days logged this week: ${daysLogged} of 5`}
              aria-valuemin={0} aria-valuemax={5} aria-valuenow={daysLogged}>
              <span style={{ width: `${Math.min(100, (daysLogged / 5) * 100)}%` }} />
            </div>
          </a>
        ))}
      </section>
    </>
  );
}
