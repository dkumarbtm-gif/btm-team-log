import { useEffect, useRef, useState } from 'preact/hooks';
import { addDays } from '../../lib/dates';
import { isOpen, isOverdue } from '../../lib/items';
import { awaitsApproval, COMPLETED_DAYS, countTasks, groupByDepartment, isBlocked, sortTasks } from '../../lib/tasks';
import type { InAccess, Person, Task, TaskPerson } from '../../store/types';
import { useSession, useStore, useToday, useWatch } from '../context';
import { LoadingCard } from '../parts/LoadingCard';
import { AddTask } from './AddTask';
import { TaskPanel } from './TaskPanel';
import { TaskTable } from './TaskTable';

type Show = 'all' | 'overdue' | 'blocked' | 'approval' | 'done';
const EVERYWHERE = '*';
const key = (department: string | null) => (department ?? '').toLowerCase();
const EMPTY: Record<Exclude<Show, 'all'>, string> = {
  overdue: 'Nothing is overdue.', blocked: 'Nothing is blocked.', approval: 'Nothing is waiting for approval.', done: 'Nothing completed in the last 30 days.',
};

/**
 * Every assigned task you can see, one table per department (pin 890164682619712816: a tinted band above
 * each table, clean rows, small tinted priority labels, one add button). `id` opens that task straight away.
 */
export function TaskOverview({ id }: { id?: string }) {
  const store = useStore();
  const { access, team } = useSession();
  const today = useToday();
  const doneFrom = addDays(today, -COMPLETED_DAYS);
  // `id` too, so a link to a task completed long ago still opens it.
  const tasks = useWatch<Task[] | null>((cb) => store.watchTasks(doneFrom, cb, id), [store, doneFrom, id], null);
  const people = useWatch<TaskPerson[]>((cb) => store.watchTaskPeople(cb), [store], []);
  const [department, setDepartment] = useState(EVERYWHERE);
  const [show, setShow] = useState<Show>('all');
  const [adding, setAdding] = useState(false);
  const [opened, setOpened] = useState<Task | null>(null);
  const [note, setNote] = useState('');

  const [linked, setLinked] = useState(id);
  useEffect(() => {
    if (!linked || !tasks) return;
    const t = tasks.find((x) => x.id === linked);
    if (t) setOpened(t); else setNote('That task isn’t on your list any more. It may have been withdrawn or given to someone else.');
    setLinked(undefined);
  }, [linked, tasks]);

  // The open task as it is now; if it leaves the list, as it was last seen.
  const now = opened && tasks?.find((t) => t.id === opened.id);
  const lastSeen = useRef<Task | null>(null);
  if (now) lastSeen.current = now;

  const all = (tasks ?? []).filter((t) => isOpen(t) || (t.doneDate ?? '') >= doneFrom);
  const groups = groupByDepartment(all);
  // A department whose last task went away shows everything again.
  const chosen = groups.some((g) => key(g.department) === department) ? department : EVERYWHERE;
  const inDepartment = groups.filter((g) => chosen === EVERYWHERE || key(g.department) === chosen);
  const counts = countTasks(inDepartment.flatMap((g) => g.tasks), today);
  const matches = (t: Task) => ({
    all: true, overdue: isOverdue(t, today), blocked: isBlocked(t), approval: awaitsApproval(t), done: !isOpen(t),
  })[show];
  const shown = inDepartment.map((g) => ({ ...g, rows: sortTasks(g.tasks.filter(matches), today) })).filter((g) => g.rows.length);

  const filters: Array<[Show, string, number]> = [
    ['all', 'All', counts.open + counts.done], ['overdue', 'Overdue', counts.overdue], ['blocked', 'Blocked', counts.blocked],
    ['approval', 'Waiting for approval', counts.approval], ['done', 'Completed', counts.done],
  ];

  return (
    <>
      <div class="page-head">
        <div>
          <h1 class="page-title">Task overview</h1>
          <p class="page-sub">{whose(access, team)} · completed tasks stay for {COMPLETED_DAYS} days</p>
        </div>
        {people.length > 0 && <button class="btn btn-primary" onClick={() => { setNote(''); setAdding(true); }}>Add task</button>}
      </div>
      {note && <p class="sync-note" role="status">{note}</p>}
      {!tasks ? <LoadingCard /> : all.length === 0
        ? <div class="card empty">{people.length ? 'No tasks yet. Add the first one.' : 'No tasks have been assigned to you yet.'}</div>
        : (
          <>
            <div class="task-filters">
              {groups.length > 1 && (
                <div class="seg" role="group" aria-label="Department">
                  <button aria-pressed={chosen === EVERYWHERE} onClick={() => setDepartment(EVERYWHERE)}>All departments</button>
                  {groups.map((g) => (
                    <button key={key(g.department)} aria-pressed={chosen === key(g.department)} onClick={() => setDepartment(key(g.department))}>{g.department ?? 'No department'}</button>
                  ))}
                </div>
              )}
              <div class="seg" role="group" aria-label="Show">
                {filters.map(([k, label, n]) => (
                  <button key={k} aria-pressed={show === k} onClick={() => setShow(k)}>{label} <span class="task-filter-count">{n}</span></button>
                ))}
              </div>
            </div>
            {shown.length === 0 && show !== 'all' && <div class="card empty">{EMPTY[show]}</div>}
            {shown.map((g) => (
              <TaskTable key={key(g.department)} title={g.department ?? 'No department'} counts={countTasks(g.tasks, today)} rows={g.rows} today={today} onOpen={setOpened} />
            ))}
          </>
        )}
      {adding && (
        <AddTask people={people} onClose={() => setAdding(false)} onAdded={(name) => {
          setAdding(false);
          setShow('all');
          setDepartment(EVERYWHERE);
          setNote(`Task given to ${name}. It’s in their day and Inbox now.`);
        }} />
      )}
      {opened && (
        <TaskPanel key={opened.id} task={now ?? (lastSeen.current?.id === opened.id ? lastSeen.current : opened)} gone={!!tasks && !now}
          tasks={all} people={people} onClose={() => setOpened(null)} />
      )}
    </>
  );
}

/** What this person is looking at. */
function whose(access: InAccess, team: Person[]): string {
  if (access.seesAll) return 'Every department';
  const parts = [...(access.manages ?? []), ...(team.length ? ['your team'] : []), 'your own tasks'];
  const words = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : 'Tasks assigned to you';
  return words[0].toUpperCase() + words.slice(1);
}
