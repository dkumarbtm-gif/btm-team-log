import { daysBetween } from '../../lib/dates';
import { isOverdue } from '../../lib/items';
import { type countTasks, isBlocked, openDeps, rowState, shortDay, TASK_STATUS_LABEL } from '../../lib/tasks';
import type { Task } from '../../store/types';
import { plural } from '../context';
import { PriorityTag } from './PriorityTag';

const COLUMNS = ['Row', 'Task', 'Priority', 'Assigned To', 'Assigned By', 'ETA', 'Status', 'Blocker / Dependency', 'Waiting for Approval By'];

/** One department's tasks. Colours always come with words: "5 days late", what blocks it, who must approve. */
export function TaskTable({ title, counts, rows, today, onOpen }: {
  title: string; counts: ReturnType<typeof countTasks>; rows: Task[]; today: string; onOpen: (t: Task) => void;
}) {
  const summary = [
    `${counts.open} open`, counts.overdue && `${counts.overdue} overdue`, counts.blocked && `${counts.blocked} blocked`,
    counts.approval && `${counts.approval} waiting for approval`,
  ].filter(Boolean).join(' · ');
  return (
    <section class="card task-group" aria-label={`${title} tasks`}>
      <div class="task-band">
        <h2>{title}</h2>
        <p>{summary}</p>
      </div>
      <div class="grid-wrap">
        <table class="table table-tasks">
          <thead><tr>{COLUMNS.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
          <tbody>
            {rows.map((t, i) => (
              <tr key={t.id} data-state={rowState(t, today)} onClick={(e) => {
                // The whole row opens the task; focus goes to its button, where it returns on closing.
                (e.currentTarget as HTMLElement).querySelector<HTMLElement>('.task-name')?.focus();
                onOpen(t);
              }}>
                <td class="task-row-number">{i + 1}</td>
                <td class="task-cell">
                  <button class="task-name" type="button">{t.text}</button>
                  {t.task.latestUpdate && <p class="task-update">{t.task.latestUpdate}</p>}
                </td>
                <td><PriorityTag priority={t.task.priority} /></td>
                <td>{t.ownerName}</td>
                <td>{t.assignedByName}</td>
                <td><Eta task={t} today={today} /></td>
                <td>
                  <span class={`chip chip-${t.status}`}>{TASK_STATUS_LABEL[t.status]}</span>
                  {t.status === 'done' && t.doneDate && <p class="task-sub">{shortDay(t.doneDate, today)}</p>}
                </td>
                <td class="task-held"><Holding task={t} today={today} /></td>
                <td class="task-approval"><Approval task={t} today={today} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const None = () => <span class="muted" aria-label="None">–</span>;

function Eta({ task: t, today }: { task: Task; today: string }) {
  const { originalEta, etaReason } = t.task;
  if (!t.target && !originalEta) return <span class="muted">Not set</span>;
  const now = t.target ? shortDay(t.target, today) : 'none';
  return (
    <>
      <span class="nowrap">{originalEta ? `${shortDay(originalEta, today)} → ${now}` : now}</span>
      {isOverdue(t, today) && <p class="task-late">{plural(daysBetween(t.target!, today), 'day')} late</p>}
      {t.target === today && t.status !== 'done' && <p class="task-sub">Due today</p>}
      {originalEta && etaReason && <p class="task-sub">{etaReason}</p>}
    </>
  );
}

const ResolveBy = ({ day, today }: { day: string; today: string }) => <p class="task-sub">Expected by {shortDay(day, today)}{day < today ? ' (passed)' : ''}</p>;

function Holding({ task: t, today }: { task: Task; today: string }) {
  if (!isBlocked(t)) return <None />;
  const { blocker, dependency, waitingOn, resolveBy } = t.task;
  return (
    <>
      {blocker && <p>{blocker}</p>}
      {openDeps(t).map((d) => <p key={d.id}>Needs “{d.text}” <span class="muted">({d.ownerName})</span></p>)}
      {dependency && <p>Needs {dependency}</p>}
      {waitingOn && <p>Waiting on {waitingOn}</p>}
      {resolveBy && <ResolveBy day={resolveBy} today={today} />}
    </>
  );
}

function Approval({ task: t, today }: { task: Task; today: string }) {
  const { approvalFrom, resolveBy } = t.task;
  if (!approvalFrom || t.status === 'done') return <None />;
  return <><p>{approvalFrom}</p>{resolveBy && !isBlocked(t) && <ResolveBy day={resolveBy} today={today} />}</>;
}
