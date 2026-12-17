import { useState } from 'preact/hooks';
import { addDays, formatDay } from '../../lib/dates';
import { isOpen, linesForDay } from '../../lib/items';
import type { Item } from '../../store/types';
import { useProjects, useSession, useStore, useToday, useWatch } from '../context';
import { AddLine } from '../parts/AddLine';
import { LineRow } from '../parts/LineRow';
import { LoadingCard } from '../parts/LoadingCard';
import { Section } from '../parts/Section';

function greeting(): string {
  const h = new Date(Date.now() + 330 * 60000).getUTCHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** `day`: open one of the last 7 days (from an Inbox link) instead of today. */
export function MyDay({ day: opened }: { day?: string } = {}) {
  const store = useStore();
  const { me } = useSession();
  const projects = useProjects();
  const today = useToday();
  // null means "today", so the page follows the date when India midnight passes.
  const [picked, setPicked] = useState<string | null>(opened ?? null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, -i));
  const day = picked && days.includes(picked) && picked !== today ? picked : today;
  const setDay = (d: string) => setPicked(d === today ? null : d);
  const dayOrNull = useWatch<Item[] | null>((cb) => store.watchDays({ owner: me.email, from: day, to: day }, cb), [store, me.email, day], null);
  const openOrNull = useWatch<Item[] | null>((cb) => store.watchOpen({ owner: me.email }, cb), [store, me.email], null);
  const loading = !dayOrNull || !openOrNull;
  const dayItems = dayOrNull ?? [];
  const openItems = openOrNull ?? [];

  const lines = linesForDay(dayItems, day);
  const shown = new Set(lines.map((i) => i.id));
  const rest = openItems.filter((i) => isOpen(i) && !shown.has(i.id));
  const carried = rest.filter((i) => !i.target).sort((a, b) => a.date.localeCompare(b.date));
  const upNext = rest.filter((i) => i.target).sort((a, b) => a.target!.localeCompare(b.target!));
  const first = me.name.replace(/\(.*?\)/g, '').trim().split(/\s+/)[0] || me.name;
  const row = (i: Item) => <LineRow key={i.id} item={i} today={today} editable projects={projects} />;

  return (
    <>
      <div class="page-head">
        <div>
          <h1 class="page-title">{greeting()}, {first}</h1>
          <p class="page-sub">{formatDay(today)} · India time</p>
        </div>
        <div class="seg" role="group" aria-label="Day">
          {days.map((d, i) => (
            <button key={d} type="button" aria-pressed={d === day} onClick={() => setDay(d)}>
              {i === 0 ? 'Today' : i === 1 ? 'Yesterday' : formatDay(d).split(' ').slice(0, 2).join(' ')}
            </button>
          ))}
        </div>
      </div>
      <p class="note">Your log is visible to you, {me.leadName ? `${me.leadName} (your team leader), ` : ''}Directors and admins.</p>
      <AddLine day={day} projects={projects} />
      {loading ? <LoadingCard /> : <>
      <Section title={day === today ? 'Today' : formatDay(day)} count={lines.length}>
        {lines.length ? <ul class="lines">{lines.map(row)}</ul>
          : <p class="empty">{day === today ? 'Nothing logged yet today.' : 'Nothing logged on this day.'}</p>}
      </Section>
      <Section title="Open" count={carried.length}>
        {carried.length ? <ul class="lines">{carried.map(row)}</ul> : <p class="empty">Nothing open. Nice.</p>}
      </Section>
      <Section title="Up next" count={upNext.length}>
        {upNext.length ? <ul class="lines">{upNext.map(row)}</ul> : <p class="empty">Nothing planned with a date.</p>}
      </Section>
      </>}
    </>
  );
}
