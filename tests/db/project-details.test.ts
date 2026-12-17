// Project descriptions and links (third migration), and filling them from the Daily Tracker import.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newDb, OWNER, refused, TODAY, type Db } from './harness';

const MEMBER = 'meera@btm-financial.com';
const MEMBER2 = 'neha@btm-financial.com';

let db: Db;
beforeAll(async () => { db = await newDb(); });
beforeEach(async () => {
  await db.reset();
  await db.seedPerson(OWNER, { admin: true, name: 'Deepak Kumar' });
  await db.seedPerson(MEMBER, { name: 'Meera Iyer' });
  await db.seedPerson(MEMBER2, { name: 'Neha Gupta' });
});

const json = (v: unknown) => JSON.stringify(v);
const project = async (who: string, name: string) => (await db.as(who, 'select public.add_project($1) as r', [name]))[0].r as string;
const patch = (who: string, id: string, p: object) => db.as(who, 'select public.update_project($1, $2::jsonb)', [id, json(p)]);
const details = async (id: string) => (await db.root('select description, links from public.projects where id = $1', [id]))[0];
const importProjects = (projects: object[]) =>
  db.as(OWNER, 'select public.import_history($1::jsonb, $2::jsonb)', [json(projects), json([])]);
const SITE = { label: 'Live site', url: 'https://btm-growth-desk.vercel.app' };

describe('project description and links', () => {
  it('the owner sets them; blank description means none', async () => {
    const id = await project(MEMBER, 'Newsletter');
    expect(await details(id)).toEqual({ description: null, links: [] });
    await patch(MEMBER, id, { description: '  Monthly team newsletter  ', links: [SITE, { label: 'Drafts', url: 'http://example.com/drafts' }] });
    expect(await details(id)).toEqual({ description: 'Monthly team newsletter', links: [SITE, { label: 'Drafts', url: 'http://example.com/drafts' }] });
    await patch(MEMBER, id, { description: '   ', links: [] });
    expect(await details(id)).toEqual({ description: null, links: [] });
  });

  it('nobody else changes them', async () => {
    const id = await project(MEMBER, 'Newsletter');
    await refused(patch(MEMBER2, id, { description: 'Not mine' }));
    await refused(patch(OWNER, id, { links: [SITE] }));
    expect(await details(id)).toEqual({ description: null, links: [] });
  });

  it('refuses unsafe or oversized details', async () => {
    const id = await project(MEMBER, 'Newsletter');
    await refused(patch(MEMBER, id, { description: 'x'.repeat(301) }));
    await refused(patch(MEMBER, id, { links: [{ label: 'Run', url: 'javascript:alert(1)' }] }));
    await refused(patch(MEMBER, id, { links: [{ label: 'Pic', url: 'data:text/html,hi' }] }));
    await refused(patch(MEMBER, id, { links: [{ label: '', url: 'https://example.com' }] }));
    await refused(patch(MEMBER, id, { links: [{ label: 'x'.repeat(41), url: 'https://example.com' }] }));
    await refused(patch(MEMBER, id, { links: [{ label: 'Long', url: `https://example.com/${'a'.repeat(490)}` }] }));
    await refused(patch(MEMBER, id, { links: [{ label: 'Extra', url: 'https://example.com', note: 'x' }] }));
    await refused(patch(MEMBER, id, { links: Array.from({ length: 6 }, (_, i) => ({ label: `L${i}`, url: 'https://example.com' })) }));
    await refused(patch(MEMBER, id, { links: { label: 'Not a list', url: 'https://example.com' } }));
    await patch(MEMBER, id, { description: 'x'.repeat(300), links: Array.from({ length: 5 }, (_, i) => ({ label: `L${i}`, url: 'https://example.com' })) });
  });
});

describe('the Daily Tracker import fills project details', () => {
  it('fills empty description and link, matching by id, then by name', async () => {
    const renamed = await project(OWNER, 'Email Studio'); // added by hand: a different id from the tracker's
    await importProjects([
      { id: 'growth', name: 'Growth Desk', active: true, order: 1, about: 'Sales app for bank leads', link: 'https://btm-growth-desk.vercel.app' },
      { id: 'email', name: 'email studio', active: true, order: 2, about: 'HTML email tool', link: '' },
    ]);
    expect(await details('growth')).toEqual({ description: 'Sales app for bank leads', links: [{ label: 'btm-growth-desk.vercel.app', url: 'https://btm-growth-desk.vercel.app' }] });
    expect(await details(renamed)).toEqual({ description: 'HTML email tool', links: [] });
    expect((await db.root(`select count(*)::int as n from public.projects where lower(name) = 'email studio'`))[0].n).toBe(2); // the tracker's id is added as before
  });

  it('never overwrites details you edited, and skips unsafe links', async () => {
    await importProjects([{ id: 'growth', name: 'Growth Desk', active: true, order: 1 }]);
    await patch(OWNER, 'growth', { description: 'My words', links: [SITE] });
    await importProjects([{ id: 'growth', name: 'Growth Desk', active: true, order: 1, about: 'Tracker words', link: 'https://other.example.com' }]);
    expect(await details('growth')).toEqual({ description: 'My words', links: [SITE] });
    await patch(OWNER, 'growth', { links: [] }); // your words stay; only the empty links fill in
    await importProjects([{ id: 'growth', name: 'Growth Desk', active: true, order: 1, about: 'Tracker words', link: 'https://other.example.com' }]);
    expect(await details('growth')).toEqual({ description: 'My words', links: [{ label: 'other.example.com', url: 'https://other.example.com' }] });
    await importProjects([{ id: 'films', name: 'Films', active: true, order: 2, about: 'x'.repeat(400), link: 'javascript:alert(1)' }]);
    const films = await details('films');
    expect(films.description).toHaveLength(300);
    expect(films.links).toEqual([]);
  });

  it('the old import call (projects without about or link) still works', async () => {
    await importProjects([{ id: 'it', name: 'IT setup', active: true, order: 1 }]);
    expect(await details('it')).toEqual({ description: null, links: [] });
    void TODAY;
  });
});
