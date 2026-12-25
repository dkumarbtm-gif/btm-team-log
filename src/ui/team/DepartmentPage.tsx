import { useState } from 'preact/hooks';
import { departmentsOf, needsAttention, type Attention, type Reason } from '../../lib/attention';
import { addDays, formatDay, weekDays } from '../../lib/dates';
import { COMPLETED_DAYS, sameDepartment } from '../../lib/tasks';
import type { Item, Person, Task } from '../../store/types';
import { useProjects, useSession, useStore, useToday, useWatch } from '../context';
import { Avatar } from '../parts/Avatar';
import { LoadingCard } from '../parts/LoadingCard';
import { href } from '../route';
import { AttentionList } from './AttentionList';
import { DepartmentIcons } from './DepartmentIcons';
import { byName } from './TeamToday';

type Show = 'all' | Reason | 'done';
const NUMBERS: Array<[Show, string, string]> = [
  ['all', 'Needs attention', 'Nothing needs attention. All on track.'],
  ['overdue', 'Overdue', 'Nothing is overdue.'],
  ['critical', 'Critical', 'No critical tasks.'],
  ['held', 'Held up', 'Nothing is held up.'],
  ['approval', 'Waiting for approval', 'Nothing is waiting for approval.'],
  ['due', 'Due in 3 days', 'Nothing is due in the next 3 days.'],
  ['done', 'Done this week', 'Nothing finished this week yet.'],
];

/**
 * What matters in one department, or in all of them (pins 220043131792638566 and 1125055550701425432: a row of
 * round icons, headline numbers that filter, cards with a status dot). Directors, admins and the owner see
 * everyone; a team leader sees their own people.
 */
export function DepartmentPage({ department }: { department?: string }) {
  const store = useStore();
  const { access, team } = useSession();
  const teamKey = team.map((p) => p.email).join(',');
  const today = useToday();
  const projects = useProjects();
  const monday = weekDays(today)[0];
  const doneFrom = addDays(today, -COMPLETED_DAYS);
  const visible = useWatch<Person[] | null>((cb) => store.watchPeople(cb), [store, teamKey], null);
  const open = useWatch<Item[] | null>((cb) => store.watchOpen({}, cb), [store, teamKey], null);
  const week = useWatch<Item[] | null>((cb) => store.watchDays({ from: monday, to: today }, cb), [store, monday, today, teamKey], null);
  const tasks = useWatch<Task[] | null>((cb) => store.watchTasks(doneFrom, cb), [store, doneFrom, teamKey], null);
  const [show, setShow] = useState<Show>('all');

  const everyone = access.seesAll ? 'Everyone' : 'My team';
  const people = visible?.filter((p) => p.active).sort(byName);
  const title = department === undefined ? everyone : (people && departmentsOf(people).find((d) => sameDepartment(d, department))) ?? department;
  const members = people?.filter((p) => department === undefined || sameDepartment(p.department, department));
  const head = (
    <div class="page-head">
      <div>
        <h1 class="page-title">{title}</h1>
        <p class="page-sub">What matters now{members?.length ? ` · ${members.length} ${members.length === 1 ? 'person' : 'people'}` : ''} · {formatDay(today)} · India time</p>
      </div>
    </div>
  );
  if (!people || !members || !open || !week || !tasks) return <>{head}<LoadingCard /></>;

  const allAttention = needsAttention(open, tasks, new Set(people.map((p) => p.email)), today);
  const icons = <DepartmentIcons people={people} attention={allAttention} current={department ?? null} />;
  if (members.length === 0) return <>{icons}{head}<div class="card empty">Nobody is in that department.</div></>;

  const emails = new Set(members.map((p) => p.email));
  const attention = allAttention.filter((a) => emails.has(a.item.owner));
  const done = finished(week, tasks, emails, monday, today);
  const pick = (s: Show) => (s === 'done' ? done : s === 'all' ? attention : attention.filter((a) => a.reasons.includes(s)));
  const rows = pick(show);
  const groups = department !== undefined ? [{ name: title, rows }] : [...departmentsOf(people), null].map((d) => {
    const owners = new Set(people.filter((p) => (d === null ? !p.department : sameDepartment(p.department, d))).map((p) => p.email));
    return { name: d ?? 'No department', rows: rows.filter((a) => owners.has(a.item.owner)) };
  }).filter((g) => g.rows.length > 0);

  return (
    <>
      {icons}
      {head}
      <div class="dept-numbers" role="group" aria-label="Show">
        {NUMBERS.map(([key, label]) => {
          const n = pick(key).length;
          return (
            <button key={key} type="button" class={`dept-number dept-number-${key}${n ? '' : ' dept-number-none'}`} aria-label={`${label}, ${n}`} aria-pressed={show === key}
              onClick={() => setShow(show === key ? 'all' : key)}>
              <span class="dept-number-value">{n}</span>
              <span class="dept-number-label">{label}</span>
            </button>
          );
        })}
      </div>
      {rows.length === 0 && <div class="card empty">{NUMBERS.find(([key]) => key === show)![2]}</div>}
      {rows.length > 0 && groups.map((g) => (
        <section key={`${g.name}-${show}`} class="card task-group" aria-label={g.name}>
          <div class="task-band">
            <h2>{g.name}</h2>
            <p>{show === 'done' ? `${g.rows.length} done this week` : `${g.rows.length} to look at`}</p>
          </div>
          <AttentionList rows={g.rows} people={members} projects={projects} today={today} />
        </section>
      ))}
      {department !== undefined && <People department={title} members={members} attention={attention} done={done} open={open} />}
    </>
  );
}

/** What these people finished this week: assigned tasks first, then the newest. */
function finished(week: Item[], tasks: Task[], owners: Set<string>, monday: string, today: string): Attention[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  return week
    .filter((i) => owners.has(i.owner) && i.status === 'done' && !!i.doneDate && i.doneDate >= monday && i.doneDate <= today)
    .map((i) => { const task = byId.get(i.id) ?? null; return { item: task ?? i, task, reasons: [] }; })
    .sort((a, b) => Number(!!b.task) - Number(!!a.task) || b.item.doneDate!.localeCompare(a.item.doneDate!) || b.item.createdAt - a.item.createdAt);
}

/** Each person in the department: how they stand, what they're on, and their page one click away. */
function People({ department, members, attention, done, open }: {
  department: string; members: Person[]; attention: Attention[]; done: Attention[]; open: Item[];
}) {
  return (
    <section aria-label={`People in ${department}`}>
      <h2 class="dept-heading">The team</h2>
      <div class="dash-grid">
        {members.map((p) => {
          const theirs = attention.filter((a) => a.item.owner === p.email);
          const late = theirs.some((a) => a.reasons.includes('overdue'));
          const working = open.filter((i) => i.owner === p.email && i.status === 'progress').sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
          return (
            <a key={p.email} class="dash-card" href={href({ name: 'person', email: p.email })}>
              <div class="dash-card-head">
                <Avatar person={p} size={48} />
                <div>
                  <div class="dash-card-name">{p.name}</div>
                  {p.title && <div class="dash-card-title">{p.title}</div>}
                </div>
              </div>
              <span class={`dash-status dash-status-${late ? 'overdue' : theirs.length ? 'not-yet' : 'logged'}`}>
                {theirs.length ? `${theirs.length} need${theirs.length === 1 ? 's' : ''} attention` : 'On track'}
              </span>
              <p class="dept-working">
                {working.length === 0 ? <span class="muted">Nothing in progress</span>
                  : <><span class="muted">Working on: </span>{working[0].text}{working.length > 1 && <span class="muted"> + {working.length - 1} more</span>}</>}
              </p>
              <div class="dash-card-stats">
                <span>Done this week: {done.filter((a) => a.item.owner === p.email).length}</span>
                <span class="muted">Open: {open.filter((i) => i.owner === p.email).length}</span>
              </div>
            </a>
          );
        })}
      </div>
    </section>
  );
}
