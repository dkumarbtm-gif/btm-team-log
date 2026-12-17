import { OWNER } from '../../lib/access';
import type { Item, Person, Project } from '../../store/types';
import { Avatar } from './Avatar';
import { href } from '../route';
import { LineRow } from './LineRow';

export function RoleLabels({ person }: { person: Person }) {
  return (
    <span class="chips-row">
      {person.email === OWNER ? <span class="role">Owner</span> : person.admin && <span class="role">Admin</span>}
      {person.director && <span class="role">Director</span>}
      {!person.active && <span class="role role-off">Off</span>}
    </span>
  );
}

export function PersonHead({ person, link = true }: { person: Person; link?: boolean }) {
  return (
    <div class="person-head">
      <Avatar person={person} size={32} />
      <div>
        {link ? <a class="person-name" href={href({ name: 'person', email: person.email })}>{person.name}</a> : <span class="person-name">{person.name}</span>}
        <div class="person-sub">{person.department && <span class="dept-chip">{person.department}</span>}<RoleLabels person={person} /></div>
      </div>
    </div>
  );
}

/** A person's card from the feed pin: grey header with name and roles, their lines below. */
export function PersonCard({ person, lines, openCount, today, projects }: {
  person: Person; lines: Item[]; openCount: number; today: string; projects: Project[];
}) {
  return (
    <section class="card" aria-label={person.name}>
      <div class="card-head">
        <PersonHead person={person} />
        {openCount > 0 && <span class="muted small">{openCount} open</span>}
      </div>
      <div class="card-body">
        <ul class="lines">{lines.map((i) => <LineRow key={i.id} item={i} today={today} editable={false} projects={projects} />)}</ul>
      </div>
    </section>
  );
}
