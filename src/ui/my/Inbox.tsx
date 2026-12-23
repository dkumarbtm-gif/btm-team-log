import { useEffect, useState } from 'preact/hooks';
import { formatMoment, inWindow } from '../../lib/dates';
import type { InboxEntry, Person } from '../../store/types';
import { href } from '../route';
import { useSession, useStore, useToday, useWatch } from '../context';
import { LoadingCard } from '../parts/LoadingCard';

const key = (e: InboxEntry) => (e.kind === 'comment' ? `c-${e.comment.id}` : `t-${e.item.id}`);

/**
 * New tasks assigned to me and comments by others on my lines (or lines I've commented on). Opening
 * the page clears the count in the menu; what was new stays listed until you leave the page.
 */
export function Inbox() {
  const store = useStore();
  const { me, access, team } = useSession();
  const today = useToday();
  // Names for other people's lines (only leaders, Directors and admins see those).
  const people = useWatch<Person[]>((cb) => (access.seesAll || team.length ? store.watchPeople(cb) : (cb([]), () => {})), [store, access.seesAll, team.length], []);
  const nameOf = (email: string) => people.find((p) => p.email === email)?.name ?? email;
  const live = useWatch<InboxEntry[] | null>((cb) => store.watchInbox(cb), [store], null);
  const [opened, setOpened] = useState<InboxEntry[] | null>(null);
  useEffect(() => {
    if (!live || opened) return;
    setOpened(live);
    if (live.length) store.markInboxSeen().catch((e) => console.error('Could not mark the Inbox as read', e));
  }, [live, opened, store]);

  const seen = new Set((live ?? []).map(key));
  const entries = [...(live ?? []), ...(opened ?? []).filter((e) => !seen.has(key(e)))].sort((a, b) => b.at - a.at);

  return (
    <section aria-label="Inbox">
      <div class="page-head">
        <div>
          <h1 class="page-title">Inbox</h1>
          <p class="page-sub">Tasks given to you, and comments on your work · India time</p>
        </div>
      </div>
      {live === null ? <LoadingCard />
        : entries.length === 0 ? <div class="card empty">Nothing new. Tasks assigned to you and new comments show here.</div>
          : (
            <ul class="inbox card">
              {entries.map((e) => {
                const mine = e.item.owner === me.email;
                // Your own line: its day on My day (the last 7 days), or My summary's history for older ones.
                // Someone else's: their page, whose history lists it by day.
                const recent = inWindow(e.item.date, today);
                // A task whose person's page you can't open (you're their Project Manager): the task itself.
                const page = access.seesAll || team.some((p) => p.email === e.item.owner);
                const link = !mine ? href(page ? { name: 'person', email: e.item.owner } : { name: 'tasks', id: e.item.id })
                  : recent ? href({ name: 'today', day: e.item.date }) : href({ name: 'summary' });
                const where = !mine ? (page ? `Open ${nameOf(e.item.owner)}’s page` : 'Open the task') : recent ? 'Open My day' : 'Open My summary';
                return (
                  <li class="inbox-entry" key={key(e)}>
                    <div class="inbox-what">
                      {e.kind === 'task'
                        ? <span><strong>{e.item.assignedByName}</strong> assigned you a task</span>
                        : <span><strong>{e.comment.authorName}</strong> commented on {mine ? 'your line' : e.comment.author === e.item.owner ? 'their line' : page ? `${nameOf(e.item.owner)}’s line` : 'a task you manage'}</span>}
                      <span class="muted small">{formatMoment(e.at)}</span>
                    </div>
                    <div class="inbox-line">{e.item.text}</div>
                    {e.kind === 'comment' && <blockquote class="inbox-quote">{e.comment.body}</blockquote>}
                    <a class="link-btn" href={link} aria-label={where}>{mine || !page ? where : 'Open their page'}</a>
                  </li>
                );
              })}
            </ul>
          )}
    </section>
  );
}
