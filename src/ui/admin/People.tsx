import { useState } from 'preact/hooks';
import { OWNER } from '../../lib/access';
import { formatDay, istToday } from '../../lib/dates';
import { sameDepartment } from '../../lib/tasks';
import type { Person } from '../../store/types';
import { useSession, useStore, useWatch } from '../context';
import { href } from '../route';
import { Avatar } from '../parts/Avatar';
import { InviteDialog } from './InviteDialog';
import { LoadingCard } from '../parts/LoadingCard';
import { byName } from '../team/TeamToday';

/** For example "18 Dec", in India time. */
export const shortDate = (ms: number) => formatDay(istToday(new Date(ms))).split(' ').slice(1).join(' ');

export function People() {
  const store = useStore();
  const { access } = useSession();
  const owner0 = access.isOwner;
  const peopleOrNull = useWatch<Person[] | null>((cb) => store.watchPeople(cb), [store], null);
  const people = peopleOrNull ?? [];
  const [error, setError] = useState('');
  const [inviting, setInviting] = useState<Person | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setError('');
    try { await fn(); } catch (e) { setError((e as Error).message); }
  };
  const sorted = [...people].sort((a, b) => Number(b.active) - Number(a.active) || byName(a, b));
  const departments = departmentsOf(people);

  return (
    <>
      <div class="page-head">
        <div>
          <h1 class="page-title">People</h1>
          <p class="page-sub">{people.filter((p) => p.active).length} on the team · only @btm-financial.com addresses can sign in</p>
        </div>
        <button class="btn" onClick={() => setPreviewing(true)}>Preview the invite email</button>
      </div>
      <AddPerson byOwner={owner0} people={people} departments={departments} />
      <DepartmentList departments={departments} />
      {error && <p class="form-error" role="alert">{error}</p>}
      {!peopleOrNull ? <div style={{ marginTop: '16px' }}><LoadingCard /></div> : <div class="card grid-wrap" style={{ marginTop: '16px' }}>
        <table class="table table-people">
          <thead>
            <tr><th>Name</th><th>Email</th><th>Department</th><th>Team leader</th><th>Project Manager of</th><th>Admin</th><th>Director</th><th>On</th><th>Last sign-in</th><th>Invite</th><th><span class="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {sorted.map((p) => {
              const owner = p.email === OWNER;
              return (
                <tr key={p.email}>
                  <td class="nowrap"><a class="people-name" href={href({ name: 'person', email: p.email })}><Avatar person={p} size={28} /><strong>{p.name}</strong></a>{owner && <span class="role" style={{ marginLeft: '8px' }}>Owner</span>}</td>
                  <td class="muted nowrap">{p.email}</td>
                  <td><DepartmentCell person={p} onSave={(department) => run(() => store.updatePerson(p.email, { department }))} /></td>
                  <td><LeaderPicker person={p} people={people} onChange={(lead) => run(() => store.updatePerson(p.email, { lead }))} /></td>
                  <td><ManagesCell person={p} people={people} departments={departments} locked={!p.lastSignInAt && !owner0} onSave={(manages) => run(() => store.updatePerson(p.email, { manages }))} /></td>
                  <td><Toggle label={`Admin: ${p.name}`} checked={p.admin || owner} disabled={owner || (!p.admin && !p.lastSignInAt && !owner0)} hint={!p.lastSignInAt && !owner && !owner0 ? notYet : undefined} onChange={(v) => run(() => store.updatePerson(p.email, { admin: v }))} /></td>
                  <td><Toggle label={`Director: ${p.name}`} checked={p.director} disabled={!p.director && !p.lastSignInAt && !owner0} hint={!p.lastSignInAt && !owner0 ? notYet : undefined} onChange={(v) => run(() => store.updatePerson(p.email, { director: v }))} /></td>
                  <td><Toggle label={`On: ${p.name}`} checked={p.active || owner} disabled={owner} onChange={(v) => run(() => store.updatePerson(p.email, { active: v }))} /></td>
                  <td class="muted nowrap">{p.lastSignInAt ? shortDate(p.lastSignInAt) : 'Never'}</td>
                  <td class="muted nowrap">{p.invitedAt ? `Invited ${shortDate(p.invitedAt)}` : 'Not sent'}</td>
                  <td>
                    <div class="line-actions">
                      {p.active && !owner && (
                        <button class="btn btn-small" onClick={() => setInviting(p)}>Send invite</button>
                      )}
                      {!p.hasHistory && !owner && (
                        <button class="btn btn-small btn-danger" onClick={() => {
                          if (window.confirm(`Remove ${p.name}? They haven’t logged anything, so nothing is lost.`)) void run(() => store.removePerson(p.email));
                        }}>Remove</button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>}
      <p class="note" style={{ marginTop: '12px' }}>
        A Project Manager gives and manages tasks for everyone in the departments you choose, on the Task overview. They don’t see those people’s daily logs.
        Switching someone off keeps their history and stops them signing in. Send invite shows you the branded email first; it goes from your own Outlook only when you click Send.
      </p>
      {inviting && <InviteDialog person={inviting} onClose={() => setInviting(null)} />}
      {previewing && <InviteDialog person={null} onClose={() => setPreviewing(false)} />}
    </>
  );
}

const notYet = 'Can be turned on after their first sign-in';
const DEPARTMENTS_ID = 'departments-in-use';

/** Departments people already have, A to Z. */
export function departmentsOf(people: Person[]): string[] {
  return [...new Set(people.map((p) => p.department).filter((d): d is string => !!d))].sort((a, b) => a.localeCompare(b));
}

/** Suggestions for every Department box on the page: type to pick one, or type a new name. */
function DepartmentList({ departments }: { departments: string[] }) {
  return <datalist id={DEPARTMENTS_ID}>{departments.map((d) => <option key={d} value={d} />)}</datalist>;
}

/** A person's department, saved when the box loses focus or Enter is pressed. */
function DepartmentCell({ person, onSave }: { person: Person; onSave: (d: string | null) => void }) {
  const [value, setValue] = useState(person.department ?? '');
  const [seen, setSeen] = useState(person.department);
  if (person.department !== seen) { setSeen(person.department); setValue(person.department ?? ''); }
  return (
    <input class="field field-dept" type="text" list={DEPARTMENTS_ID} aria-label={`Department: ${person.name}`} placeholder="—" maxLength={40}
      value={value} onInput={(e) => setValue((e.target as HTMLInputElement).value)}
      onChange={(e) => { const v = (e.target as HTMLInputElement).value.trim(); if (v !== (person.department ?? '')) onSave(v || null); }} />
  );
}

/** The departments someone is Project Manager of: they manage those people's tasks, without seeing their logs. */
function ManagesCell({ person, people, departments, locked, onSave }: {
  person: Person; people: Person[]; departments: string[]; locked: boolean; onSave: (d: string[]) => void;
}) {
  const manages = person.manages ?? [];
  const left = departments.filter((d) => !manages.some((m) => sameDepartment(m, d)));
  return (
    <div class="pm-cell" role="group" aria-label={`Project Manager of: ${person.name}`}>
      {manages.map((d) => (
        <span class="dept-chip pm-chip" key={d}>
          <span>{d}</span>
          {!people.some((p) => sameDepartment(p.department, d)) && ' (nobody in it)'}
          <button type="button" aria-label={`Stop ${person.name} being Project Manager of ${d}`} onClick={() => onSave(manages.filter((x) => x !== d))}>×</button>
        </span>
      ))}
      {(left.length > 0 || manages.length === 0) && (
        <select class="field" aria-label={`Add a department for ${person.name} to manage`} value="" disabled={locked || left.length === 0}
          title={locked ? notYet : left.length ? undefined : 'Give people a department first'}
          onChange={(e) => {
            const el = e.target as HTMLSelectElement;
            const d = el.value;
            el.value = '';
            if (d) onSave([...manages, d]);
          }}>
          <option value="">{manages.length ? 'Add…' : '—'}</option>
          {left.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      )}
    </div>
  );
}

/** People who can lead: switched on and signed in at least once. */
const canLead = (people: Person[], except?: string) => people.filter((x) => x.email !== except && x.active && x.lastSignInAt !== null).sort(byName);

/** One team leader per person: anyone switched on who has signed in, other than the person. */
function LeaderPicker({ person, people, onChange }: { person: Person; people: Person[]; onChange: (lead: string | null) => void }) {
  const eligible = canLead(people, person.email);
  const current = person.lead && !eligible.some((x) => x.email === person.lead) ? person.lead : null;
  return (
    <select class="field" aria-label={`Team leader: ${person.name}`} value={person.lead ?? ''}
      onChange={(e) => { const v = (e.target as HTMLSelectElement).value; onChange(v || null); }}>
      <option value="">—</option>
      {current && <option value={current}>{person.leadName ?? current} (can’t lead now)</option>}
      {eligible.map((x) => <option key={x.email} value={x.email}>{x.name}</option>)}
    </select>
  );
}

function Toggle({ label, checked, disabled = false, hint, onChange }: { label: string; checked: boolean; disabled?: boolean; hint?: string; onChange: (v: boolean) => void }) {
  return (
    <label class="toggle" title={hint}>
      <input type="checkbox" aria-label={label} checked={checked} disabled={disabled}
        onChange={(e) => onChange((e.target as HTMLInputElement).checked)} />
    </label>
  );
}

function AddPerson({ byOwner, people }: { byOwner: boolean; people: Person[]; departments: string[] }) {
  const store = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('');
  const [lead, setLead] = useState('');
  const [admin, setAdmin] = useState(false);
  const [director, setDirector] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: Event) => {
    e.preventDefault();
    setError('');
    try {
      await store.addPerson({ email, name, admin: byOwner && admin, director: byOwner && director, department: department || null, lead: lead || null });
      setName(''); setEmail(''); setAdmin(false); setDirector(false); setDepartment(''); setLead('');
    } catch (err) {
      setError((err as Error).message);
    }
  };
  return (
    <form class="card" onSubmit={submit}>
      <div class="form-grid">
        <input class="field" type="text" aria-label="Name" placeholder="Name" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
        <input class="field" type="text" inputMode="email" aria-label="Email" placeholder="name@btm-financial.com" style={{ minWidth: '240px' }}
          value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} />
        <input class="field" type="text" list={DEPARTMENTS_ID} aria-label="Department" placeholder="Department" maxLength={40}
          value={department} onInput={(e) => setDepartment((e.target as HTMLInputElement).value)} />
        <select class="field" aria-label="Team leader" value={lead} onChange={(e) => setLead((e.target as HTMLSelectElement).value)}>
          <option value="">No team leader</option>
          {canLead(people).map((x) => <option key={x.email} value={x.email}>{x.name}</option>)}
        </select>
        {byOwner && <label class="toggle"><input type="checkbox" checked={admin} onChange={(e) => setAdmin((e.target as HTMLInputElement).checked)} />Admin</label>}
        {byOwner && <label class="toggle"><input type="checkbox" checked={director} onChange={(e) => setDirector((e.target as HTMLInputElement).checked)} />Director</label>}
        <button class="btn btn-primary" type="submit">Add person</button>
        <span class="muted small">Use the address they sign in to Microsoft with. Adding someone sends nothing; use Send invite when you’re ready.{byOwner ? ' As the owner you can make someone admin or Director straight away; other admins can only after the person’s first sign-in.' : ' Admin and Director can be turned on after their first sign-in.'}</span>
      </div>
      {error && <p class="form-error" role="alert" style={{ padding: '0 16px 12px', margin: 0 }}>{error}</p>}
    </form>
  );
}
