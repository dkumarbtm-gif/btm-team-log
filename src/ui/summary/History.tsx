import { useState } from 'preact/hooks';
import { addMonths, formatDay, formatMonth, istToday, monthDays, monthStart } from '../../lib/dates';
import type { Item, Person } from '../../store/types';
import { useProjects, useSession, useStore, useToday, useWatch } from '../context';
import { DayMarker } from '../parts/DayMarker';
import { LineRow } from '../parts/LineRow';
import { LoadingCard } from '../parts/LoadingCard';

/**
 * A person's whole history by month, newest first. The current month is open; a month that is over is
 * collapsed, and its lines load only when it is opened (fewer reads on the free plan).
 */
export function History({ person }: { person: Person }) {
  const store = useStore();
  const today = useToday();
  const current = monthStart(today);
  const earliest = useWatch<string | null>((cb) => store.watchEarliest(person.email, cb), [store, person.email], null);
  // From a week before someone was added (lines can be back-filled 6 days), or their earliest line
  // if older (history brought in from the Daily Tracker).
  const joined = monthStart(istToday(new Date(person.addedAt - 7 * 86400000)));
  const first = earliest && monthStart(earliest) < joined ? monthStart(earliest) : joined;
  const months: string[] = [];
  for (let m = current; m >= first; m = addMonths(m, -1)) months.push(m);
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const isOpen = (m: string) => toggled[m] ?? m === current;

  return (
    <section class="history" aria-label="History">
      <h2 class="section-title" style={{ marginTop: '32px' }}>History</h2>
      {months.map((m) => (
        <div class="month" key={m}>
          <div class="month-row">
            <button class="month-head" aria-expanded={isOpen(m)} onClick={() => setToggled({ ...toggled, [m]: !isOpen(m) })}>
              {formatMonth(m)}
            </button>
            {m === current && <span class="muted small">this month</span>}
          </div>
          {isOpen(m) && <MonthLog email={person.email} month={m} />}
        </div>
      ))}
    </section>
  );
}

function MonthLog({ email, month }: { email: string; month: string }) {
  const store = useStore();
  const { me } = useSession();
  const today = useToday();
  const projects = useProjects();
  const days = monthDays(month);
  const last = days[days.length - 1];
  const items = useWatch<Item[] | null>((cb) => store.watchDays({ owner: email, from: month, to: last }, cb), [store, email, month], null);
  if (!items) return <LoadingCard />;
  const lines = items.filter((i) => i.date >= month && i.date <= last);
  const dates = [...new Set(lines.map((i) => i.date))].sort().reverse();
  if (dates.length === 0) return <p class="empty">Nothing logged this month</p>;
  return (
    <div class="feed-list month-log">
      {dates.map((d) => (
        <section class="feed-day" key={d} aria-label={formatDay(d)}>
          <DayMarker day={d} today={today} />
          <div class="card card-body">
            <ul class="lines">
              {lines.filter((i) => i.date === d).sort((a, b) => a.createdAt - b.createdAt)
                .map((i) => <LineRow key={i.id} item={i} today={today} editable={email === me.email} projects={projects} />)}
            </ul>
          </div>
        </section>
      ))}
    </div>
  );
}
