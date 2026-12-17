import { formatDay } from '../../lib/dates';

/** Day marker from the feed pin: large date number, weekday, and "Today" in red. */
export function DayMarker({ day, today }: { day: string; today: string }) {
  const [weekday, num] = formatDay(day).split(' ');
  return (
    <div class="day-marker">
      <h3 class="sr-only">{formatDay(day)}</h3>
      <div class="day-num" aria-hidden="true">{num}</div>
      <div class="day-name" aria-hidden="true">{weekday}</div>
      {day === today && <div class="day-today" aria-hidden="true">Today</div>}
    </div>
  );
}
