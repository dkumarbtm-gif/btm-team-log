import { useState } from 'preact/hooks';
import { why, type Attention } from '../../lib/attention';
import { formatDay } from '../../lib/dates';
import { STATUS_LABEL } from '../../lib/items';
import { shortDay, TASK_STATUS_LABEL } from '../../lib/tasks';
import type { Person, Project } from '../../store/types';
import { projectLabel } from '../context';
import { Avatar } from '../parts/Avatar';
import { href } from '../route';
import { PriorityTag } from '../tasks/PriorityTag';

const FIRST = 8;

/** Lines with who has them and why they matter; each opens to show more. Starts short. */
export function AttentionList({ rows, people, projects, today }: { rows: Attention[]; people: Person[]; projects: Project[]; today: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, FIRST);
  return (
    <>
      <ul class="why-list">
        {shown.map((a) => <Row key={a.item.id} attention={a} person={people.find((p) => p.email === a.item.owner)} projects={projects} today={today} />)}
      </ul>
      {rows.length > shown.length && <button class="link-btn why-more" type="button" onClick={() => setAll(true)}>Show all {rows.length}</button>}
    </>
  );
}

function Row({ attention: a, person, projects, today }: { attention: Attention; person: Person | undefined; projects: Project[]; today: string }) {
  const [open, setOpen] = useState(false);
  const { item, task } = a;
  const name = person?.name ?? item.owner;
  const facts: Array<[string, string | null]> = [
    ['Status', (task ? TASK_STATUS_LABEL : STATUS_LABEL)[item.status]],
    [task ? 'ETA' : 'Due', item.target && shortDay(item.target, today)],
    ['Project', projectLabel(projects, item.project)],
    ['Assigned by', item.assignedByName],
    ['Expected resolution', task?.task.resolveBy ? shortDay(task.task.resolveBy, today) : null],
    ['Latest update', task?.task.latestUpdate ?? null],
    ['Details', item.details],
  ];
  return (
    <li class="why-row" data-reason={a.reasons[0] ?? 'done'}>
      <button class="why-head" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {person && <Avatar person={person} size={36} />}
        <span class="why-main">
          <span class="why-text">{item.text}</span>
          <span class="why-who">{name}</span>
        </span>
        <span class="why-tags">
          {task?.task.priority === 'P1' && item.status !== 'done' && <PriorityTag priority="P1" />}
          {why(a, today).map((w) => <span key={w.words} class={`why why-${w.reason}`}>{w.words}</span>)}
          {item.status === 'done' && item.doneDate && <span class="why why-done">Done {formatDay(item.doneDate)}</span>}
        </span>
        <span class="why-chevron" aria-hidden="true" />
      </button>
      {open && (
        <div class="why-more-info">
          <dl>{facts.filter((f): f is [string, string] => !!f[1]).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <p class="why-links">
            {task && <a href={href({ name: 'tasks', id: item.id })}>Open task</a>}
            <a href={href({ name: 'person', email: item.owner })}>Open {name}’s page</a>
          </p>
        </div>
      )}
    </li>
  );
}
