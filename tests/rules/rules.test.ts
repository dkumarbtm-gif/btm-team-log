import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
import { addDays, istToday } from '../../src/lib/dates';
import { OWNER } from '../../src/lib/access';

type Db = firebase.firestore.Firestore;
const server = () => firebase.firestore.FieldValue.serverTimestamp();
const now = () => firebase.firestore.Timestamp.now();
const dayAgo = () => firebase.firestore.Timestamp.fromMillis(Date.now() - 86400000);

let env: RulesTestEnvironment;
const today = istToday();
const old = addDays(today, -8);

const ADMIN = 'ada@btm-financial.com';
const DIRECTOR = 'dina@btm-financial.com';
const MEMBER = 'mina@btm-financial.com';
const MEMBER2 = 'mo@btm-financial.com';
const OFF = 'olga@btm-financial.com';
const NEW = 'nell@btm-financial.com';

const person = (email: string, o: Record<string, unknown> = {}) => ({
  email, name: email.split('@')[0], admin: false, director: false, active: true,
  addedAt: dayAgo(), addedBy: OWNER, invitedAt: null, lastSignInAt: now(), hasHistory: true, lead: null, leadName: null, leadSince: null, title: null, phone: null, photo: null, ...o,
});
const item = (owner: string, o: Record<string, unknown> = {}) => ({
  owner, text: 'Website review with the vendor', status: 'done', project: null, date: today,
  target: null, doneDate: today, createdAt: now(), updatedAt: now(), ...o,
});
const newItem = (owner: string, o: Record<string, unknown> = {}) => ({ ...item(owner), createdAt: server(), updatedAt: server(), ...o });

const as = (email: string, provider: 'microsoft.com' | 'password' = 'microsoft.com'): Db =>
  env.authenticatedContext(email.replace(/[^a-z0-9]/gi, '_'), { email, firebase: { sign_in_provider: provider } }).firestore() as unknown as Db;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-btm-team-log',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(async () => { await env?.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Db;
    await db.doc(`people/${OWNER}`).set(person(OWNER, { admin: true }));
    await db.doc(`people/${ADMIN}`).set(person(ADMIN, { admin: true }));
    await db.doc(`people/${DIRECTOR}`).set(person(DIRECTOR, { director: true }));
    await db.doc(`people/${MEMBER}`).set(person(MEMBER, { lead: MEMBER2, leadName: 'mo', leadSince: now() }));
    await db.doc(`people/${MEMBER2}`).set(person(MEMBER2));
    await db.doc(`people/${OFF}`).set(person(OFF, { active: false }));
    await db.doc(`people/${NEW}`).set(person(NEW, { hasHistory: false, lastSignInAt: null }));
    await db.doc('items/m-today').set(item(MEMBER));
    await db.doc('items/m-old-done').set(item(MEMBER, { date: old, doneDate: old }));
    await db.doc('items/m-old-open').set(item(MEMBER, { date: old, status: 'progress', doneDate: null }));
    await db.doc('items/d-today').set(item(DIRECTOR));
    await db.doc('items/o-today').set(item(OFF));
    await db.doc('projects/p1').set({ name: 'Growth Desk', active: true, order: 1 });
  });
});

describe('who gets in', () => {
  it('turns away other domains', async () => {
    await assertFails(as('x@gmail.com').doc('items/m-today').get());
    await assertFails(as('x@gmail.com').collection('people').get());
  });
  it('turns away BTM emails signed in some other way than Microsoft', async () => {
    await assertFails(as(MEMBER, 'password').doc('items/m-today').get());
  });
  it('turns away BTM people with no person record', async () => {
    await assertFails(as('stranger@btm-financial.com').doc('items/m-today').get());
  });
  it('turns away switched-off people', async () => {
    await assertFails(as(OFF).doc('items/o-today').get());
  });
  it('lets BTM Microsoft accounts read only their own person record, so the app can say why they are out', async () => {
    await assertSucceeds(as(OFF).doc(`people/${OFF}`).get());
    await assertSucceeds(as('stranger@btm-financial.com').doc('people/stranger@btm-financial.com').get());
    await assertFails(as('stranger@btm-financial.com').doc(`people/${MEMBER}`).get());
    await assertFails(as('x@gmail.com').doc('people/x@gmail.com').get());
  });
  it('turns away a look-alike domain', async () => {
    await assertFails(as('mina@btm-financial.com.evil.com').doc('items/m-today').get());
  });
});

describe('who sees what', () => {
  it('members see their own lines only', async () => {
    await assertSucceeds(as(MEMBER).doc('items/m-today').get());
    await assertFails(as(MEMBER).doc('items/d-today').get());
  });
  it('members can list their own lines but not everyone\'s', async () => {
    await assertSucceeds(as(MEMBER).collection('items').where('owner', '==', MEMBER).get());
    await assertFails(as(MEMBER).collection('items').get());
  });
  it('members can read their own person record but not the team list', async () => {
    await assertSucceeds(as(MEMBER).doc(`people/${MEMBER}`).get());
    await assertFails(as(MEMBER).collection('people').get());
  });
  it('Directors see everyone but change nothing of others', async () => {
    await assertSucceeds(as(DIRECTOR).doc('items/m-today').get());
    await assertSucceeds(as(DIRECTOR).collection('items').get());
    await assertSucceeds(as(DIRECTOR).collection('people').get());
    await assertFails(as(DIRECTOR).doc('items/m-today').update({ text: 'Changed by someone else', updatedAt: server() }));
    await assertFails(as(DIRECTOR).doc('people/new@btm-financial.com').set(person('new@btm-financial.com', { addedAt: server(), addedBy: DIRECTOR, hasHistory: false })));
  });
});

describe('managing people', () => {
  const fresh = (email: string, by: string) => person(email, { addedAt: server(), addedBy: by, hasHistory: false, lastSignInAt: null, invitedAt: null });
  it('admins add people by lowercase BTM email', async () => {
    await assertSucceeds(as(ADMIN).doc('people/asha@btm-financial.com').set(fresh('asha@btm-financial.com', ADMIN)));
  });
  it('rejects mixed-case ids and other domains', async () => {
    await assertFails(as(ADMIN).doc('people/Asha@btm-financial.com').set(fresh('Asha@btm-financial.com', ADMIN)));
    await assertFails(as(ADMIN).doc('people/x@gmail.com').set(fresh('x@gmail.com', ADMIN)));
  });
  it('admins change roles but not other people\'s lines', async () => {
    await assertSucceeds(as(ADMIN).doc(`people/${MEMBER}`).update({ director: true }));
    await assertFails(as(ADMIN).doc('items/m-today').update({ text: 'Changed by an admin', updatedAt: server() }));
  });
  it('the owner can create their own record before anyone else exists', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => { await (ctx.firestore() as unknown as Db).doc(`people/${OWNER}`).delete(); });
    await assertSucceeds(as(OWNER).doc(`people/${OWNER}`).set({ ...fresh(OWNER, OWNER), admin: true }));
    await env.withSecurityRulesDisabled(async (ctx) => { await (ctx.firestore() as unknown as Db).doc(`people/${OWNER}`).delete(); });
    await assertFails(as(OWNER).doc(`people/${OWNER}`).set(fresh(OWNER, OWNER)));
  });
  it('new people start as plain members who have never signed in', async () => {
    await assertFails(as(ADMIN).doc('people/asha@btm-financial.com').set({ ...fresh('asha@btm-financial.com', ADMIN), director: true }));
    await assertFails(as(ADMIN).doc('people/asha@btm-financial.com').set({ ...fresh('asha@btm-financial.com', ADMIN), admin: true }));
    await assertFails(as(ADMIN).doc('people/asha@btm-financial.com').set({ ...fresh('asha@btm-financial.com', ADMIN), lastSignInAt: now() }));
  });
  it('gives admin or Director only to someone who has signed in at least once', async () => {
    await assertFails(as(ADMIN).doc(`people/${NEW}`).update({ director: true }));
    await assertFails(as(ADMIN).doc(`people/${NEW}`).update({ admin: true }));
    await assertSucceeds(as(ADMIN).doc(`people/${MEMBER}`).update({ admin: true }));
    await assertSucceeds(as(ADMIN).doc(`people/${DIRECTOR}`).update({ director: false }));
  });
  it('lets the owner add someone as admin or Director straight away', async () => {
    await assertSucceeds(as(OWNER).doc('people/pnair@btm-financial.com').set({ ...fresh('pnair@btm-financial.com', OWNER), admin: true }));
    await assertSucceeds(as(OWNER).doc(`people/${NEW}`).update({ director: true }));
  });
  it('nobody can switch off, demote or remove the owner', async () => {
    await assertFails(as(ADMIN).doc(`people/${OWNER}`).update({ active: false }));
    await assertFails(as(ADMIN).doc(`people/${OWNER}`).update({ admin: false }));
    await assertFails(as(ADMIN).doc(`people/${OWNER}`).delete());
  });
  it('removes only people with no history', async () => {
    await assertSucceeds(as(ADMIN).doc(`people/${NEW}`).delete());
    await assertFails(as(ADMIN).doc(`people/${MEMBER}`).delete());
  });
  it('lets people stamp their own sign-in time and history flag, nothing else', async () => {
    await assertSucceeds(as(MEMBER).doc(`people/${MEMBER}`).update({ lastSignInAt: server() }));
    await assertFails(as(MEMBER).doc(`people/${MEMBER}`).update({ admin: true }));
    await assertSucceeds(as(NEW).doc(`people/${NEW}`).update({ hasHistory: true }));
    await assertFails(as(MEMBER).doc(`people/${MEMBER}`).update({ hasHistory: false }));
  });
});

describe('adding lines', () => {
  it('adds a valid line for today', async () => {
    await assertSucceeds(as(MEMBER).collection('items').doc().set(newItem(MEMBER)));
  });
  it('allows back-filling 6 days but not 7, and never the future', async () => {
    await assertSucceeds(as(MEMBER).collection('items').doc().set(newItem(MEMBER, { date: addDays(today, -6), doneDate: addDays(today, -6) })));
    await assertFails(as(MEMBER).collection('items').doc().set(newItem(MEMBER, { date: addDays(today, -7), doneDate: addDays(today, -7) })));
    await assertFails(as(MEMBER).collection('items').doc().set(newItem(MEMBER, { date: addDays(today, 1), doneDate: addDays(today, 1) })));
  });
  it('rejects bad text, unknown statuses and lines for someone else', async () => {
    await assertFails(as(MEMBER).collection('items').doc().set(newItem(MEMBER, { text: 'ab' })));
    await assertFails(as(MEMBER).collection('items').doc().set(newItem(MEMBER, { text: 'x'.repeat(121) })));
    await assertFails(as(MEMBER).collection('items').doc().set(newItem(MEMBER, { status: 'dropped' })));
    await assertFails(as(MEMBER).collection('items').doc().set(newItem(MEMBER2)));
  });
  it('requires server times, no extra fields and a doneDate only when done', async () => {
    await assertFails(as(MEMBER).collection('items').doc().set(newItem(MEMBER, { createdAt: now() })));
    await assertFails(as(MEMBER).collection('items').doc().set(newItem(MEMBER, { hours: 3 })));
    await assertFails(as(MEMBER).collection('items').doc().set(newItem(MEMBER, { status: 'planned', doneDate: today })));
    await assertSucceeds(as(MEMBER).collection('items').doc().set(newItem(MEMBER, { status: 'planned', doneDate: null, target: addDays(today, 3) })));
  });
  it('a first line must also mark the person as having history', async () => {
    await assertFails(as(NEW).collection('items').doc().set(newItem(NEW)));
    const db = as(NEW);
    const batch = db.batch();
    batch.set(db.collection('items').doc(), newItem(NEW));
    batch.update(db.doc(`people/${NEW}`), { hasHistory: true });
    await assertSucceeds(batch.commit());
  });
});

describe('bringing in old history', () => {
  const longAgo = addDays(today, -30);
  it('lets only the owner add lines before the 7-day window, up to 250 characters', async () => {
    await assertSucceeds(as(OWNER).doc('items/tracker-a').set(newItem(OWNER, { date: longAgo, doneDate: longAgo, text: 'x'.repeat(200) })));
    await assertFails(as(OWNER).doc('items/tracker-b').set(newItem(OWNER, { date: longAgo, doneDate: longAgo, text: 'x'.repeat(251) })));
    await assertFails(as(OWNER).doc('items/tracker-c').set(newItem(OWNER, { date: addDays(today, 1), doneDate: addDays(today, 1) })));
    await assertFails(as(MEMBER).doc('items/tracker-d').set(newItem(MEMBER, { date: longAgo, doneDate: longAgo })));
    await assertFails(as(MEMBER).doc('items/tracker-e').set(newItem(MEMBER, { text: 'x'.repeat(121) })));
  });
  it('keep tracker line names for the owner, so nobody can block the import', async () => {
    await assertFails(as(MEMBER).doc('items/tracker-next-0').set(newItem(MEMBER)));
    await assertSucceeds(as(MEMBER).collection('items').doc().set(newItem(MEMBER)));
  });
});

describe('changing and deleting lines', () => {
  it('edits recent lines fully but never moves them to someone else', async () => {
    await assertSucceeds(as(MEMBER).doc('items/m-today').update({ text: 'Website review, second round', updatedAt: server() }));
    await assertFails(as(MEMBER).doc('items/m-today').update({ owner: MEMBER2, updatedAt: server() }));
  });
  it('freezes old done lines', async () => {
    await assertFails(as(MEMBER).doc('items/m-old-done').update({ text: 'Rewritten history', updatedAt: server() }));
    await assertFails(as(MEMBER).doc('items/m-old-done').update({ status: 'progress', doneDate: null, updatedAt: server() }));
  });
  it('lets old open lines be finished or retargeted, but not reworded', async () => {
    await assertSucceeds(as(MEMBER).doc('items/m-old-open').update({ target: addDays(today, 2), updatedAt: server() }));
    await assertFails(as(MEMBER).doc('items/m-old-open').update({ text: 'Reworded old line', updatedAt: server() }));
    await assertSucceeds(as(MEMBER).doc('items/m-old-open').update({ status: 'done', doneDate: today, updatedAt: server() }));
    // Once finished, it's an old done line and is frozen like the others.
    await assertFails(as(MEMBER).doc('items/m-old-open').update({ target: addDays(today, 3), updatedAt: server() }));
  });
  it('deletes old open lines and recent lines, not old done lines or others\' lines', async () => {
    await assertSucceeds(as(MEMBER).doc('items/m-old-open').delete());
    await assertFails(as(MEMBER).doc('items/m-old-done').delete());
    await assertSucceeds(as(MEMBER).doc('items/m-today').delete());
    await assertFails(as(MEMBER).doc('items/d-today').delete());
  });
});

describe('profiles', () => {
  const jpeg = 'data:image/jpeg;base64,' + 'A'.repeat(2000);
  it('let people edit their own name, job title, phone and photo', async () => {
    await assertSucceeds(as(MEMBER).doc(`people/${MEMBER}`).update({ name: 'Mina K', title: 'Sales associate', phone: '+91 98765 43210', photo: jpeg }));
    await assertSucceeds(as(MEMBER).doc(`people/${MEMBER}`).update({ photo: null, title: null, phone: null }));
  });
  it('never let people edit someone else\'s profile, or their own roles', async () => {
    await assertFails(as(MEMBER).doc(`people/${MEMBER2}`).update({ title: 'Changed by someone else' }));
    await assertFails(as(MEMBER).doc(`people/${MEMBER}`).update({ title: 'Boss', admin: true }));
  });
  it('take only small JPEG photos and sensible phone numbers', async () => {
    await assertFails(as(MEMBER).doc(`people/${MEMBER}`).update({ photo: 'data:image/png;base64,AAAA' }));
    await assertFails(as(MEMBER).doc(`people/${MEMBER}`).update({ photo: 'data:image/jpeg;base64,' + 'A'.repeat(40000) }));
    await assertFails(as(MEMBER).doc(`people/${MEMBER}`).update({ phone: 'call me maybe' }));
    await assertFails(as(MEMBER).doc(`people/${MEMBER}`).update({ title: 'x'.repeat(81) }));
  });
});

describe('team leaders', () => {
  it('see their team member\'s lines, and nobody else\'s', async () => {
    await assertSucceeds(as(MEMBER2).doc('items/m-today').get());
    await assertFails(as(MEMBER2).doc('items/d-today').get());
  });
  it('can query a team member\'s lines, but not others\' or everyone\'s', async () => {
    await assertSucceeds(as(MEMBER2).collection('items').where('owner', '==', MEMBER).get());
    await assertFails(as(MEMBER2).collection('items').where('owner', '==', DIRECTOR).get());
    await assertFails(as(MEMBER2).collection('items').get());
  });
  it('can list their team, but not everyone', async () => {
    await assertSucceeds(as(MEMBER2).collection('people').where('lead', '==', MEMBER2).get());
    await assertFails(as(MEMBER2).collection('people').get());
  });
  it('can\'t change their team\'s lines', async () => {
    await assertFails(as(MEMBER2).doc('items/m-today').update({ text: 'Changed by the leader', updatedAt: server() }));
  });
  it('who are removed and added again don\'t get their old team back', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore() as unknown as Db;
      await db.doc(`people/${MEMBER2}`).delete();
      await db.doc(`people/${MEMBER2}`).set(person(MEMBER2, { addedAt: now(), lastSignInAt: null, hasHistory: false }));
    });
    await assertFails(as(MEMBER2).doc('items/m-today').get());
    await assertFails(as(MEMBER2).collection('items').where('owner', '==', MEMBER).get());
  });
  it('lose access when switched off', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => { await (ctx.firestore() as unknown as Db).doc(`people/${MEMBER2}`).update({ active: false }); });
    await assertFails(as(MEMBER2).doc('items/m-today').get());
  });
  it('are set by admins, only to someone switched on who has signed in, never to themselves', async () => {
    await assertSucceeds(as(ADMIN).doc(`people/${MEMBER2}`).update({ lead: DIRECTOR, leadName: 'dina', leadSince: server() }));
    await assertFails(as(ADMIN).doc(`people/${MEMBER2}`).update({ lead: DIRECTOR, leadName: 'dina', leadSince: dayAgo() }));
    await assertFails(as(ADMIN).doc(`people/${MEMBER2}`).update({ lead: NEW, leadName: 'nell', leadSince: server() }));
    await assertFails(as(ADMIN).doc(`people/${MEMBER2}`).update({ lead: OFF, leadName: 'olga', leadSince: server() }));
    await assertFails(as(ADMIN).doc(`people/${MEMBER}`).update({ lead: MEMBER, leadName: 'mina', leadSince: server() }));
    await assertSucceeds(as(ADMIN).doc(`people/${MEMBER}`).update({ lead: null, leadName: null, leadSince: null }));
  });
  it('can\'t be set by members, or on new people', async () => {
    await assertFails(as(MEMBER).doc(`people/${MEMBER}`).update({ lead: DIRECTOR, leadName: 'dina', leadSince: server() }));
    const fresh = person('asha@btm-financial.com', { addedAt: server(), addedBy: ADMIN, hasHistory: false, lastSignInAt: null, invitedAt: null });
    await assertFails(as(ADMIN).doc('people/asha@btm-financial.com').set({ ...fresh, lead: MEMBER2, leadName: 'mo', leadSince: server() }));
  });
});

describe('projects', () => {
  it('everyone on the team reads them, only admins change them', async () => {
    await assertSucceeds(as(MEMBER).collection('projects').get());
    await assertFails(as(MEMBER).doc('projects/p2').set({ name: 'New project', active: true, order: 2 }));
    await assertSucceeds(as(ADMIN).doc('projects/p2').set({ name: 'New project', active: true, order: 2 }));
  });
});
