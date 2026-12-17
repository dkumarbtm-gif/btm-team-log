import { useState } from 'preact/hooks';
import { addDays, formatDay, inWindow, weekDays } from '../../lib/dates';
import { linesForDay } from '../../lib/items';
import type { Item } from '../../store/types';
import { useProjects, useSession, useStore, useToday, useWatch } from '../context';
import { AddLine } from '../parts/AddLine';
import { DayMarker } from '../parts/DayMarker';
import { LineRow } from '../parts/LineRow';
import { LoadingCard } from '../parts/LoadingCard';

export function weekLabel(days: string[]): string {
  const [, a, am] = formatDay(days[0]).split(' ');
  const [, b, bm] = formatDay(days[6]).split(' ');
  return am === bm ? `${a} – ${b} ${bm}` : `${a} ${am} – ${b} ${bm}`;
}

export function WeekSwitcher({ anchor, setAnchor, today }: { anchor: string; setAnchor: (d: string | null) => void; today: string }) {
  const days = weekDays(anchor);
  return (
    <div class="toolbar">
      <button class="btn" aria-label="Previous week" onClick={() => setAnchor(addDays(anchor, -7))}>←</button>
      <button class="btn" onClick={() => setAnchor(null)} disabled={days.includes(today)}>This week</button>
      <button class="btn" aria-label="Next week" onClick={() => setAnchor(addDays(anchor, 7))}>→</button>
      <strong style={{ marginLeft: '8px' }}>{weekLabel(days)}</strong>
    </div>
  );
}

export function MyWeek() {
  const store = useStore();
  const { me } = useSession();
  const projects = useProjects();
  const today = useToday();
  const [picked, setAnchor] = useState<string | null>(null);
  const anchor = picked ?? today;
  const days = weekDays(anchor);
  const itemsOrNull = useWatch<Item[] | null>((cb) => store.watchDays({ owner: me.email, from: days[0], to: days[6] }, cb), [store, me.email, days[0]], null);
  const items = itemsOrNull ?? [];
  // Days of this week that can still be filled in (the 7-day window), newest first.
  const fillable = days.filter((d) => inWindow(d, today)).reverse();

  return (
    <>
      <div class="page-head">
        <div>
          <h1 class="page-title">My week</h1>
          <p class="page-sub">Monday to Sunday, India time</p>
        </div>
        <WeekSwitcher anchor={anchor} setAnchor={setAnchor} today={today} />
      </div>
      {fillable.length > 0 && <AddLine key={days[0]} days={fillable} projects={projects} />}
      {!itemsOrNull ? <LoadingCard /> : <div class="feed-list">
        {days.map((d) => {
          const lines = linesForDay(items, d);
          return (
            <section class="feed-day" key={d} aria-label={formatDay(d)}>
              <DayMarker day={d} today={today} />
              <div class="card card-body">
                {lines.length ? <ul class="lines">{lines.map((i) => <LineRow key={i.id} item={i} today={today} editable projects={projects} />)}</ul>
                  : <p class="empty">—</p>}
              </div>
            </section>
          );
        })}
      </div>}
    </>
  );
}
