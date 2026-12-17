import type { Person } from '../../store/types';
import { useSession, useStore, useWatch } from '../context';
import { History } from '../summary/History';
import { ImportTracker } from '../summary/ImportTracker';
import { Summary } from '../summary/Summary';

/** One person (or yourself on My summary): their summary board, then their history by month. */
export function PersonPage({ email }: { email: string }) {
  const store = useStore();
  const { me, access } = useSession();
  const mine = email === me.email;
  const people = useWatch<Person[] | null>((cb) => (mine ? (cb([]), () => {}) : store.watchPeople(cb)), [store, mine], null);
  const person = mine ? me : people?.find((p) => p.email === email);
  return (
    <>
      <Summary email={email} />
      {mine && access.isOwner && <ImportTracker />}
      {person && <History person={person} />}
    </>
  );
}
