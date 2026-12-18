import { ProjectAbout, ProjectLinks } from '../parts/ProjectLinks';
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { OWNER } from '../../lib/access';
import { addMonths, daysBetween, formatDay, formatMonth, monthDays, monthStart, weekDays } from '../../lib/dates';
import { summarize, type Summary as Sum } from '../../lib/summary';
import type { Item, Person, Project } from '../../store/types';
import { plural, projectLabel, useProjects, useSession, useStore, useToday, useWatch } from '../context';
import { WeekSwitcher } from '../my/MyWeek';
import { Avatar } from '../parts/Avatar';
import { LoadingCard } from '../parts/LoadingCard';
import { StickyNote, type NoteColour } from './StickyNote';

const DONE_MAX = 24; // Done is the wide box: it has room for plenty
const MAX_NOTES = 12;
/** Must match `.board-grid` in styles.css: the height of one grid row, and the gap between boxes. */
const ROW = 8;
const GAP = 12;

/** A person's week as a board of sticky notes (pin 1085367578982845504). */
export function Summary({ email }: { email: string }) {
  const store = useStore();
  const { me, team, access } = useSession();
  const today = useToday();
  const projects = useProjects();
  // Directors, admins and the owner see the month first (the big picture), then the week; everyone else the week first.
  const monthFirst = access.seesAll;
  const [period, setPeriod] = useState<'week' | 'month'>(monthFirst ? 'month' : 'week');
  const [picked, setAnchor] = useState<string | null>(null);
  const days = period === 'week' ? weekDays(picked ?? today) : monthDays(picked ?? today);
  const last = days[days.length - 1];
  const word = period === 'week' ? 'this week' : 'this month';
  const choose = (p: 'week' | 'month') => { setPeriod(p); setAnchor(null); };
  const mine = email === me.email;
  const people = useWatch<Person[] | null>((cb) => (mine ? (cb([]), () => {}) : store.watchPeople(cb)), [store, mine], null);
  const week = useWatch<Item[] | null>((cb) => store.watchDays({ owner: email, from: days[0], to: last }, cb), [store, email, days[0], last], null);
  const open = useWatch<Item[] | null>((cb) => store.watchOpen({ owner: email }, cb), [store, email], null);

  const person = mine ? me : people?.find((p) => p.email === email);
  if (people && !mine && !person) return <div class="card empty">That person isn’t on the team.</div>;
  if (!person || !week || !open) return <LoadingCard />;

  const s = summarize(week, open, days, today);
  const leads = mine ? team.length : access.seesAll && people ? people.filter((p) => p.lead === email).length : 0;

  return (
    <div class="summary">
      <div class="page-head">
        <div>
          <h1 class="page-title">{mine ? 'My summary' : person.name}</h1>
          <p class="page-sub">The {period} at a glance · India time</p>
        </div>
        <div class="toolbar">
          <div class="seg" role="group" aria-label="Period">
            {(monthFirst ? (['month', 'week'] as const) : (['week', 'month'] as const)).map((p) => (
              <button key={p} type="button" aria-pressed={period === p} onClick={() => choose(p)}>{p === 'week' ? 'Week' : 'Month'}</button>
            ))}
          </div>
          {period === 'week'
            ? <WeekSwitcher anchor={days[0]} setAnchor={setAnchor} today={today} />
            : <MonthSwitcher anchor={days[0]} setAnchor={setAnchor} today={today} />}
        </div>
      </div>
      <div class="summary-layout">
      <div class="board">
        <Numbers s={s} word={word} />
        <PackedGrid>
          <NoteSection wide max={DONE_MAX} title={`Done ${word}`} empty="Nothing done" colour="done" items={s.done} projects={projects} meta={(i) => i.doneDate ? formatDay(i.doneDate) : ''} />
          <NoteSection title="In progress" empty="Nothing in progress" colour="progress" items={s.progress} projects={projects} meta={(i) => `Open ${plural(daysBetween(i.date, today), 'day')}`} />
          <NoteSection title="Waiting" empty="Nothing waiting" colour="waiting" items={s.waiting} projects={projects} meta={(i) => i.target ? `Due ${formatDay(i.target)}` : ''} />
          <NoteSection title="Up next" empty="Nothing planned" colour="planned" items={s.upNext} projects={projects} meta={(i) => i.target ? `Due ${formatDay(i.target)}` : 'No date'} />
          <NoteSection title="Overdue" empty="Nothing overdue" colour="overdue" items={s.overdue} projects={projects} meta={(i) => `${plural(daysBetween(i.target!, today), 'day')} late`} />
          <Slot wide>
            <section class="board-box" aria-label={`Projects ${word}`}>
              <h2 class="board-title">Projects {word}</h2>
              {s.projects.length === 0 ? <p class="board-empty">No lines {word}</p> : (
                <ul class="stickies">
                  {s.projects.map((p) => {
                    const project = projects.find((x) => x.id === p.project);
                    const name = projectLabel(projects, p.project) ?? 'No project';
                    return (
                      <StickyNote key={p.project ?? '-'} colour="project" title={project?.description ? `${name}: ${project.description}` : name}
                        extra={project && (project.description || project.links.length > 0) ? <>
                          {project.description && <span class="sticky-desc">{project.description}</span>}
                          <ProjectLinks links={project.links} />
                        </> : undefined}>
                        <strong class="sticky-count">{p.count}</strong>{name}
                      </StickyNote>
                    );
                  })}
                </ul>
              )}
            </section>
          </Slot>
        </PackedGrid>
      </div>
      <aside class="summary-side" aria-label={`About ${person.name}`}>
        <ProfileCard person={person} leads={leads} />
        <ProjectsCard projects={projects.filter((p) => p.owner === person.email && p.active).sort((a, b) => a.order - b.order)} />
      </aside>
      </div>
    </div>
  );
}

/** The person's active projects, with what each is and its links. */
function ProjectsCard({ projects }: { projects: Project[] }) {
  return (
    <section class="board-box side-projects" aria-label="Projects">
      <h2 class="board-title">Projects</h2>
      {projects.length === 0 ? <p class="board-empty">No projects yet</p> : (
        <ul class="side-project-list">
          {projects.map((p) => <li key={p.id}><strong>{p.name}</strong><ProjectAbout project={p} /></li>)}
        </ul>
      )}
    </section>
  );
}

function ProfileCard({ person, leads }: { person: Person; leads: number }) {
  const roles = [person.email === OWNER ? 'Owner' : person.admin && 'Admin', person.director && 'Director', !person.active && 'Off'].filter(Boolean);
  return (
    <section class="profile-card" aria-label="Profile">
      <Avatar person={person} size={72} class="profile-avatar" />
      <p class="profile-name">{person.name}</p>
      {person.title && <p>{person.title}</p>}
      {person.department && <p>{person.department}</p>}
      {roles.length > 0 && <p class="profile-roles">{roles.join(' · ')}</p>}
      <p>{person.leadName ? `Team leader: ${person.leadName}` : 'No team leader'}</p>
      {leads > 0 && <p>Leads {plural(leads, 'person').replace('persons', 'people')}</p>}
      <p class="profile-email">{person.email}</p>
    </section>
  );
}

function MonthSwitcher({ anchor, setAnchor, today }: { anchor: string; setAnchor: (d: string | null) => void; today: string }) {
  return (
    <div class="toolbar">
      <button class="btn" aria-label="Previous month" onClick={() => setAnchor(addMonths(anchor, -1))}>←</button>
      <button class="btn" onClick={() => setAnchor(null)} disabled={monthStart(anchor) === monthStart(today)}>This month</button>
      <button class="btn" aria-label="Next month" onClick={() => setAnchor(addMonths(anchor, 1))}>→</button>
      <strong style={{ marginLeft: '8px' }}>{formatMonth(anchor)}</strong>
    </div>
  );
}

function Numbers({ s, word }: { s: Sum; word: string }) {
  const tiles: Array<[string, string]> = [
    [`Done ${word}`, String(s.doneCount)],
    ['Days logged', `${s.daysLogged} of ${s.workDays}`],
    ['Open now', String(s.openCount)],
    ['Overdue now', String(s.overdueCount)],
  ];
  return (
    <section class="board-box board-numbers" aria-label="This week">
      {tiles.map(([label, value]) => (
        <div key={label} class={`tile${label === 'Overdue now' && s.overdueCount > 0 ? ' tile-alert' : ''}`} role="group" aria-label={label}>
          <span class="tile-value">{value}</span>
          <span class="tile-label">{label}</span>
        </div>
      ))}
      <p class="tiles-note">Open now and Overdue now show where things stand today, whichever week you look at.</p>
    </section>
  );
}

/**
 * The boxes of the board, packed together: each box is placed by its own height (`grid-row-end: span n` on its
 * slot, measured here), and the grid fills the first free space with the next box ("dense"). So a short box
 * never leaves a hole beside a tall one, and Waiting, Up next and Overdue sit right under whatever is above.
 */
function PackedGrid({ children }: { children: ComponentChildren }) {
  const grid = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = grid.current;
    if (!el) return;
    const fit = () => {
      const slots = [...el.querySelectorAll<HTMLElement>(':scope > .board-slot')];
      const heights = slots.map((slot) => slot.firstElementChild?.getBoundingClientRect().height ?? 0); // read first,
      slots.forEach((slot, i) => { slot.style.gridRowEnd = `span ${Math.max(1, Math.ceil((heights[i] + GAP) / ROW))}`; }); // then write
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(fit); // a box changes height when notes come or go, or the width changes how they wrap
    el.querySelectorAll<HTMLElement>(':scope > .board-slot > *').forEach((box) => watch.observe(box));
    return () => watch.disconnect();
  });
  return <div class="board-grid" ref={grid}>{children}</div>;
}

function Slot({ wide = false, children }: { wide?: boolean; children: ComponentChildren }) {
  return <div class={`board-slot${wide ? ' board-slot-wide' : ''}`}>{children}</div>;
}

function NoteSection({ title, empty, colour, items, projects, meta, wide = false, max = MAX_NOTES }: {
  title: string; empty: string; colour: NoteColour; items: Item[]; projects: Project[]; meta: (i: Item) => string; wide?: boolean; max?: number;
}) {
  const shown = items.slice(0, max);
  return (
    <Slot wide={wide}>
      <section class="board-box" aria-label={title}>
        <h2 class="board-title">{title}{items.length > 0 && <span class="count" aria-hidden="true">{items.length}</span>}</h2>
        {items.length === 0 ? <p class="board-empty">{empty}</p> : (
          <ul class="stickies">
            {shown.map((i) => {
              const project = projectLabel(projects, i.project);
              return <StickyNote key={i.id} colour={colour} title={i.text} meta={[project, meta(i)].filter(Boolean).join(' · ')}>{i.text}</StickyNote>;
            })}
            {items.length > max && <span class="sticky-more">+ {items.length - max} more</span>}
          </ul>
        )}
      </section>
    </Slot>
  );
}
