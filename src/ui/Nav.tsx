import { href, type Route } from './route';
import type { InboxEntry } from '../store/types';
import { useSession, useStore, useWatch } from './context';
import { useIntro } from './Intro';
import { Avatar } from './parts/Avatar';

type Link = { route: Route; label: string; count?: number };

export function Nav({ current }: { current: Route['name'] }) {
  const store = useStore();
  const { me, access, team } = useSession();
  const intro = useIntro();
  const inbox = useWatch<InboxEntry[]>((cb) => store.watchInbox(cb), [store], []);
  const overview: Link = { route: { name: 'tasks' }, label: 'Task overview' };
  const hasTeam = access.seesAll || team.length > 0;
  const runs = !!access.manages?.length;
  const groups: Array<{ title: string; links: Link[] }> = [
    { title: 'Me', links: [
      { route: { name: 'summary' }, label: 'My summary' },
      { route: { name: 'today' }, label: 'My day' },
      { route: { name: 'week' }, label: 'My week' },
      ...(hasTeam || runs ? [] : [overview]),
      { route: { name: 'inbox' }, label: 'Inbox', count: inbox.length },
      { route: { name: 'projects' }, label: 'My projects' },
      { route: { name: 'profile' }, label: 'My profile' },
    ] },
  ];
  if (hasTeam) {
    const teamGroup: { title: string; links: Link[] } = { title: access.seesAll ? 'Team' : 'My team', links: [
      { route: { name: 'dashboard' }, label: 'Dashboard' },
      overview,
      { route: { name: 'team' }, label: 'Team today' },
      { route: { name: 'team-week' }, label: 'Team week' },
      { route: { name: 'overdue' }, label: 'Overdue' },
    ] };
    // Directors, admins and the owner start from the team, so their Team group goes above Me.
    if (access.seesAll) groups.unshift(teamGroup); else groups.push(teamGroup);
  }
  if (runs && !hasTeam) groups.push({ title: 'My department', links: [overview] });
  if (access.admin) {
    groups.push({ title: 'Admin', links: [{ route: { name: 'people' }, label: 'People' }] });
  }
  const roles = [access.isOwner && 'Owner', !access.isOwner && access.admin && 'Admin', me.director && 'Director', runs && 'Project Manager'].filter(Boolean).join(' · ');
  return (
    <nav class="nav" aria-label="Main">
      <div class="brand">
        <img class="nav-logo" src={`${import.meta.env.BASE_URL}brand/btm-logo-ink.png`} alt="BTM Financial" width={97} height={40} />
        <span class="brand-name">Team Log</span>
      </div>
      <div class="nav-groups">
        {groups.map((g) => (
          <div class="nav-group" key={g.title} role="group" aria-label={g.title}>
            <div class="nav-title" aria-hidden="true">{g.title}</div>
            {g.links.map((l) => (
              <a key={l.label} class="nav-link" href={href(l.route)} aria-label={l.count ? `${l.label}, ${l.count} new` : undefined} aria-current={current === l.route.name || (current === 'person' && l.route.name === 'team') || (current === 'department' && l.route.name === 'dashboard') ? 'page' : undefined}>
                {l.label}
                {l.count ? <span class="nav-count" aria-hidden="true">{l.count}</span> : null}
              </a>
            ))}
          </div>
        ))}
      </div>
      <div class="nav-foot">
        <a class="nav-me" href="#/profile" title="My profile">
          <Avatar person={me} size={32} />
          <span>
            <span class="nav-name">{me.name}</span>
            {roles && <span class="nav-roles">{roles}</span>}
          </span>
        </a>
        <button class="btn btn-ghost-dark" onClick={() => void store.signOut()}>Sign out</button>
        {intro.available && <button class="link-btn nav-intro" type="button" onClick={intro.watch}><span aria-hidden="true">▶ </span>Watch the intro</button>}
      </div>
    </nav>
  );
}

export function initials(name: string): string {
  const parts = name.replace(/\(.*?\)/g, '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}
