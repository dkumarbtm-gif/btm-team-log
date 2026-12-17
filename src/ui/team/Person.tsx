import { canAssign } from '../../lib/collab';
import type { Person } from '../../store/types';
import { useProjects, useSession, useStore, useWatch } from '../context';
import { AssignTask } from '../parts/AssignTask';
import { DepartmentStrip } from './DepartmentStrip';
import { History } from '../summary/History';
import { ImportTracker } from '../summary/ImportTracker';
import { Summary } from '../summary/Summary';

/** One person (or yourself on My summary): their summary board, then their history by month. */
export function PersonPage({ email }: { email: string }) {
  const store = useStore();
  const { me, access, team } = useSession();
  const projects = useProjects();
  const mine = email === me.email;
  const people = useWatch<Person[] | null>((cb) => (mine ? (cb([]), () => {}) : store.watchPeople(cb)), [store, mine], null);
  const person = mine ? me : people?.find((p) => p.email === email);
  return (
    <>
      {!mine && person && <DepartmentStrip person={person} />}
      <Summary email={email} />
      {mine && access.isOwner && <ImportTracker />}
      {!mine && person && canAssign(access, team, person) && <AssignTask person={person} projects={projects} />}
      {person && <History person={person} />}
    </>
  );
}
