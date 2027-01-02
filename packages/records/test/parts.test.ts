// Places, teams and legal companies, and who belongs where. Everything is asked with the role of the app, in two copies of it, and past the app by hand.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, test } from 'node:test';
import type { CompanyPart, LogPerson, PartChange, PartDone } from '@madav-hr-management-v1/shared';
import { Client, Pool } from 'pg';
import { askWithin } from '../src/companies.ts';
import { madeUp, openRecords, startTryingRecords, type KeptCompany, type PartToAdd, type Records, type TryingRecords } from '../src/index.ts';
import { actingIn } from '../src/log.ts';
import { partRecords } from '../src/parts.ts';

const CHANGED = { state: 'changed' };
const GB = { country: 'GB', currency: 'GBP', dates: 'dd/MM/yyyy', numbers: '1,234,567.89', zone: 'Europe/London' };
const [amina, bo] = madeUp[0]?.people as unknown as [LogPerson, LogPerson];
const chen = madeUp[1]?.people[0] as LogPerson;
const who = ({ id, name }: LogPerson) => ({ id, name });

let trying: TryingRecords;
let one: Records;
let two: Records;
let a: KeptCompany;
let b: KeptCompany;
before(async () => {
  trying = await startTryingRecords();
  const open = () => openRecords(trying.appAddress, { shapeAddress: trying.shapeAddress, onLost: () => undefined });
  [one, two] = [open(), open()];
  await one.shape();
  [a, b] = await trying.companies() as [KeptCompany, KeptCompany];
  await trying.people();
});
after(async () => { await one?.close(); await two?.close(); await trying?.stop(); });
// Each test begins with a company that has its people and its one legal company, and nothing else.
beforeEach(() => trying.directly(`delete from old_name; delete from belonging; update team set above = null, above_level = null, closed = null; delete from team; delete from place; delete from next_thing;
  update legal_company set main = false; update legal_company l set closed = null, main = true where id = (select id from legal_company f where f.company = l.company order by id limit 1);
  delete from legal_company where not main; update legal_company l set name = c.name from company c where c.id = l.company; update entry set ended = null where person = '${bo.id}' and ended is not null`));

const of = (records: Records = one, company = a) => records.of(company.id);
const me = who(amina);
/** Adds one, and gives back its key. */
async function add(part: CompanyPart, name: string, more: { above?: string; zone?: string } = {}): Promise<string> {
  const id = randomUUID();
  const what: PartToAdd = part === 'team' ? { part, id, name, above: more.above ?? null } : { part, id, name, follows: { ...GB, ...(more.zone && { zone: more.zone }) } };
  assert.deepEqual(await of().addPart(me, what), CHANGED, name);
  return id;
}
const change = (part: CompanyPart, id: string, what: PartChange, records = one): Promise<PartDone | undefined> => of(records).changePart(me, part, id, what);
const gives = (person: string, to: { legalCompany?: string; place?: string | null; team?: string | null }, records = one) => of(records).changeBelonging(me, person, to);
const where = async (person: string) => { const is = (await of().readBelonging()).find(({ id }) => id === person); assert.ok(is); const { id, name, ...rest } = is; return rest; };
const legal = async () => (await of().readParts()).legalCompanies;
const mainOne = async () => (await legal()).find(({ main }) => main)?.id ?? '';
const teamOf = async (id: string) => (await of().readParts()).teams.find((is) => is.id === id);
/** The newest lines of the log, the oldest of them first: the kind, the field and for whom. */
const lines = async (many: number) => (await of().readLog({ most: many })).reverse().map(({ kind, fields, forWhom }) => [kind, ...[fields.part ?? fields.setting ?? []].flat(), ...(forWhom ? [forWhom] : [])].join(' '));
const newest = async () => (await of().readLog({ most: 1 }))[0]?.number ?? 0;
/** Past the app, by hand, with its own role, in the company of Amina. */
async function byHand<T>(work: (ask: (sql: string, values?: unknown[]) => Promise<Record<string, unknown>[]>) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: trying.appAddress, statement_timeout: 5000 });
  await client.connect();
  const ask = async (sql: string, values?: unknown[]) => (await client.query<Record<string, unknown>>(sql, values)).rows;
  try { await ask('begin'); await ask("select set_config('madav.company', $1, true)", [a.id]); const is = await work(ask); await ask('commit'); return is; } finally { await client.end(); }
}

describe('adding and renaming', () => {
  test('two places and three teams, one of them under another: they are there, with their line in the log and off the list of what comes next', async () => {
    const before = await newest();
    await add('place', 'Old mill');
    const far = await add('place', 'Lisbon desk', { zone: 'Europe/Lisbon' });
    const sales = await add('team', 'Sales');
    await add('team', 'Shop');
    const north = await add('team', 'North', { above: sales });
    const { places, teams } = await of().readParts();
    assert.deepEqual(places.map(({ name, zone, open, people }) => [name, zone, open, people]), [['Lisbon desk', 'Europe/Lisbon', true, 0], ['Old mill', 'Europe/London', true, 0]]);
    assert.deepEqual(teams.map(({ name, above }) => [name, above]), [['North', sales], ['Sales', undefined], ['Shop', undefined]]);
    assert.equal(await of().zoneOf(far), 'Europe/Lisbon');
    assert.deepEqual(await lines(5), ['part-added place', 'part-added place', 'part-added team', 'part-added team', 'part-added team']);
    assert.deepEqual(await of().readNext(), [{ thing: 'places', how: 'done' }, { thing: 'teams', how: 'done' }]);
    // The same press that comes twice, because its first answer was lost, makes one.
    assert.deepEqual(await of(two).addPart(me, { part: 'team', id: north, name: 'North', above: sales }), CHANGED);
    assert.equal((await of().readParts()).teams.length, 3);
    assert.equal(await newest(), before + 5);
    // The other company has none of it.
    assert.deepEqual(await of(one, b).readParts().then((is) => [is.places, is.teams]), [[], []]);
  });

  test('the same name, whatever its capitals, blanks and accents: it is asked, and with a yes both are there', async () => {
    const cafe = await add('place', 'Café Nord');
    const other = await add('place', 'Harbour');
    for (const name of ['CAFE NORD', 'cafenord', 'Cafe\u0301  nord']) assert.deepEqual(await of().addPart(me, { part: 'place', id: randomUUID(), name, follows: GB }), { state: 'same-name', name: 'Café Nord', open: true }, name);
    assert.deepEqual(await change('place', other, { name: 'cafe nord' }), { state: 'same-name', name: 'Café Nord', open: true });
    assert.equal((await of().readParts()).places.length, 2);
    assert.deepEqual(await change('place', other, { name: 'Café Nord', sure: true }), CHANGED);
    // Its own name, written another way, is no second one.
    assert.deepEqual(await change('place', cafe, { open: false }), CHANGED);
    await change('place', other, { name: 'Harbour' });
    assert.deepEqual(await change('place', cafe, { name: 'CAFÉ NORD' }), CHANGED);
    assert.deepEqual(await change('place', other, { name: 'Cafe nord' }), { state: 'same-name', name: 'CAFÉ NORD', open: false }, 'also where that one is closed');
    // A team of that name is something else.
    await add('team', 'Harbour');
  });

  test('renamed: the new name stands everywhere at once, and what it was called before can be asked for every moment', async () => {
    const team = await add('team', 'First');
    await gives(bo.id, { team });
    const moments = [new Date()];
    for (const name of ['Second', 'Third']) { await new Promise((go) => { setTimeout(go, 5); }); assert.deepEqual(await change('team', team, { name }, two), CHANGED); await new Promise((go) => { setTimeout(go, 5); }); moments.push(new Date()); }
    assert.equal((await teamOf(team))?.name, 'Third');
    assert.deepEqual(await Promise.all(moments.map((when) => of().nameAt('team', team, when))), ['First', 'Second', 'Third']);
    assert.equal((await where(bo.id)).team, team);
    assert.deepEqual(await lines(2), ['part-renamed team', 'part-renamed team']);
    const before = await newest();
    assert.deepEqual(await change('team', team, { name: 'Third' }), CHANGED);
    assert.equal(await newest(), before, 'the name it has already is no act');
    // The name of the whole company is that of its main legal one. Changed on the page of the settings, the old one is kept too.
    const at = new Date();
    await of().changeSetting(me, { setting: 'name', value: 'Paper Moon' });
    assert.deepEqual([await of().nameAt('legal-company', await mainOne(), at), await of().nameAt('legal-company', await mainOne(), new Date())], [a.name, 'Paper Moon']);
    // The app can take nothing of it away, nor write it over.
    for (const sql of ["update old_name set name = 'x'", 'delete from old_name', 'delete from team', 'delete from place', 'delete from legal_company', 'delete from belonging']) await assert.rejects(byHand((ask) => ask(sql)), /permission denied/, sql);
  });
});

describe('no team under itself', () => {
  test('neither directly nor in a circle over several, and no deeper than 20', async () => {
    const top = await add('team', 'Top');
    const middle = await add('team', 'Middle', { above: top });
    const low = await add('team', 'Low', { above: middle });
    for (const above of [top, middle, low]) assert.deepEqual(await change('team', top, { above }), { state: 'circle' });
    const before = await newest();
    assert.equal((await teamOf(top))?.above, undefined);
    assert.deepEqual(await change('team', low, { above: top }), CHANGED);
    assert.deepEqual(await change('team', middle, { above: low }), CHANGED);
    assert.deepEqual(await change('team', middle, { above: null }), CHANGED);
    assert.deepEqual(await lines(3), ['team-moved', 'team-moved', 'team-moved']);
    assert.equal(await newest(), before + 3);
    let above = low;
    for (let level = 3; level <= 20; level += 1) above = await add('team', `Level ${level}`, { above });
    assert.deepEqual(await of().addPart(me, { part: 'team', id: randomUUID(), name: 'Level 21', above }), { state: 'too-deep' });
    assert.deepEqual(await change('team', top, { above: middle }), { state: 'too-deep' }, 'with all that stand under it');
  });

  test('PostgreSQL itself lets no circle in, past the app, whatever level is written', async () => {
    const top = await add('team', 'Top');
    const low = await add('team', 'Low', { above: top });
    for (let level = 1; level <= 20; level += 1) for (const [team, above] of [[top, low], [top, top]]) await assert.rejects(byHand((ask) => ask('update team set above = $2, above_level = $3 where id = $1', [team, above, level])), /violates (foreign key|check) constraint/, String(level));
    await assert.rejects(byHand((ask) => ask('update team set above = $2 where id = $1', [top, low])), /violates check constraint/);
    await assert.rejects(byHand((ask) => ask('update team set above_level = 7 where id = $1', [low])), /violates foreign key/);
    // Nor under a team of another company.
    const theirs = randomUUID();
    await of(one, b).addPart(who(chen), { part: 'team', id: theirs, name: 'Theirs' });
    await assert.rejects(byHand((ask) => ask('update team set above = $2, above_level = 1 where id = $1', [top, theirs])), /violates foreign key/);
  });

  test('two people change two teams at the same moment and would close a circle together: one is refused, in the app and past it', async () => {
    const ids = [await add('team', 'One'), await add('team', 'Two'), await add('team', 'Three')] as [string, string, string];
    await change('team', ids[2], { above: ids[1] });
    for (let turn = 0; turn < 8; turn += 1) {
      const [first, second] = await Promise.all([change('team', ids[0], { above: ids[2] }, one), change('team', ids[1], { above: ids[0] }, two)]);
      assert.deepEqual([first?.state, second?.state].sort(), ['changed', 'circle']);
      for (const id of ids.slice(0, 2)) await change('team', id, { above: null });
    }
    for (let turn = 0; turn < 8; turn += 1) {
      const under = (team: string, above: string) => byHand((ask) => ask('update team set above = $2, above_level = (select level from team where id = $2) where id = $1', [team, above])).then(() => 'done', () => 'refused');
      const both = await Promise.all([under(ids[0], ids[2]), under(ids[1], ids[0])]);
      assert.ok(both.includes('refused'), both.join());
      const round = await trying.directly('with recursive up as (select id, above, 1 as n from team union all select up.id, t.above, n + 1 from up join team t on t.id = up.above where n < 30) select from up where n = 30');
      assert.equal(round.length, 0);
      for (const id of ids.slice(0, 2)) await change('team', id, { above: null });
    }
  });
});

describe('closing and opening again', () => {
  test('a closed place cannot be chosen any more, still stands where it was used, and can be opened again', async () => {
    const [mill, shop] = [await add('place', 'Mill'), await add('place', 'Shop')];
    await gives(bo.id, { place: mill });
    assert.deepEqual(await lines(1), ['belonging-changed place Bo Example']);
    assert.deepEqual(await change('place', mill, { open: false }), { state: 'asks', people: 1, teams: 0 });
    assert.deepEqual(await change('place', mill, { open: false, people: mill }), { state: 'closed' }, 'nobody goes where it closes');
    assert.deepEqual(await change('place', mill, { open: false, people: shop }), CHANGED);
    assert.deepEqual(await lines(2), ['belonging-changed place Bo Example', 'part-closed place']);
    assert.equal((await where(bo.id)).place, shop);
    assert.deepEqual((await of().readParts()).places.map(({ name, open, people }) => [name, open, people]), [['Mill', false, 0], ['Shop', true, 1]]);
    assert.deepEqual([await of().zoneOf(mill), await of().nameAt('place', mill, new Date())], ['Europe/London', 'Mill'], 'whoever looks it up still finds it');
    assert.deepEqual(await gives(bo.id, { place: mill }), { state: 'closed' });
    await assert.rejects(byHand((ask) => ask('update belonging set place = $1', [mill])), /violates foreign key/, 'nor past the app');
    assert.deepEqual(await change('place', mill, { open: true }), CHANGED);
    assert.deepEqual(await lines(1), ['part-opened place']);
    assert.deepEqual(await gives(bo.id, { place: mill }), CHANGED);
    assert.deepEqual(await change('place', mill, { open: false, people: null }), CHANGED, 'to no place at all, where that is said');
    assert.equal((await where(bo.id)).place, undefined);
  });

  test('a team with people and with open teams under it asks where both go, and moves all of it in one go with the closing', async () => {
    const [old, next] = [await add('team', 'Old'), await add('team', 'Next')];
    const [low, shut] = [await add('team', 'Low', { above: old }), await add('team', 'Shut', { above: old })];
    await change('team', shut, { open: false });
    await gives(bo.id, { team: old });
    for (const to of [{}, { people: next }, { teams: next }]) assert.deepEqual(await change('team', old, { open: false, ...to }), { state: 'asks', people: 1, teams: 1 });
    assert.deepEqual(await change('team', old, { open: false, people: next, teams: low }), { state: 'circle' });
    // When the closing fails at its very end, nobody was moved.
    await trying.directly("alter table log add constraint trying_stop check (kind <> 'part-closed') not valid");
    const before = await newest();
    try { await assert.rejects(change('team', old, { open: false, people: next, teams: next })); } finally { await trying.directly('alter table log drop constraint trying_stop'); }
    assert.deepEqual([(await where(bo.id)).team, (await teamOf(low))?.above, (await teamOf(old))?.open, await newest()], [old, old, true, before]);
    assert.deepEqual(await change('team', old, { open: false, people: low, teams: next }), CHANGED);
    assert.deepEqual([(await where(bo.id)).team, (await teamOf(low))?.above, (await teamOf(shut))?.above], [low, next, old], 'a closed one stays where it was');
    assert.deepEqual(await lines(3), ['team-moved', 'belonging-changed team Bo Example', 'part-closed team']);
    for (const team of [low, next]) assert.deepEqual(await change('team', team, { above: old }), { state: 'closed' });
    assert.deepEqual(await change('team', shut, { open: true }), { state: 'closed' }, 'the one above it is opened first');
    await assert.rejects(byHand((ask) => ask('update team set closed = null where id = $1', [shut])), /violates foreign key/);
    await assert.rejects(byHand((ask) => ask('update team set closed = now() where id = $1', [next])), /violates foreign key/);
  });

  test('whoever has left is not asked about, holds nothing open, and keeps what they had', async () => {
    const place = await add('place', 'Mill');
    await gives(bo.id, { place });
    await trying.directly(`update entry set ended = now() where person = '${bo.id}'`);
    assert.equal(await gives(bo.id, { place: null }), undefined);
    assert.equal((await of().readParts()).places[0]?.people, 0);
    assert.deepEqual(await change('place', place, { open: false }), CHANGED);
    assert.deepEqual(await trying.directly(`select place from belonging where person = '${bo.id}'`), [{ place }]);
  });

  test('one closes a team while another puts somebody into it: nobody stands in a closed one, in the app and past it', async () => {
    const team = await add('team', 'Busy');
    const inside = async () => (await trying.directly('select from belonging b join team t on t.id = b.team where b.here and t.closed is not null')).length;
    for (let turn = 0; turn < 8; turn += 1) {
      const [closed, put] = await Promise.all([change('team', team, { open: false }, one), gives(bo.id, { team }, two)]);
      assert.ok((closed?.state === 'changed' && put?.state === 'closed') || (closed?.state === 'asks' && put?.state === 'changed'), `${closed?.state} ${put?.state}`);
      assert.equal(await inside(), 0);
      await change('team', team, { open: true });
      await gives(bo.id, { team: null });
    }
    // From here on Bo has a line of their own, which is changed by hand.
    await gives(bo.id, { team });
    await gives(bo.id, { team: null });
    for (let turn = 0; turn < 8; turn += 1) {
      const both = await Promise.allSettled([byHand((ask) => ask('update team set closed = now() where id = $1', [team])), byHand((ask) => ask('update belonging set team = $1 where person = $2', [team, bo.id]))]);
      assert.equal(both.filter(({ status }) => status === 'rejected').length, 1);
      assert.equal(await inside(), 0);
      await trying.directly('update belonging set team = null; update team set closed = null');
    }
  });
});

describe('several legal companies', () => {
  test('the second one: everybody has the one there was, and each can be given one of the two. Nobody is ever without', async () => {
    const first = await mainOne();
    assert.deepEqual((await of().readBelonging()).map(({ legalCompany }) => legalCompany), [first, first, first], 'with one, everybody has it, and nothing is written down');
    assert.equal((await trying.directly('select from belonging')).length, 0);
    const second = await add('legal-company', 'Oceania');
    assert.deepEqual(await trying.directly(`select distinct legal_company as is from belonging where company = '${a.id}'`), [{ is: first }]);
    assert.deepEqual((await legal()).map(({ name, main, people }) => [name, main, people]), [[a.name, true, 3], ['Oceania', false, 0]]);
    assert.deepEqual(await gives(bo.id, { legalCompany: second }), CHANGED);
    assert.deepEqual(await lines(1), ['belonging-changed legal-company Bo Example']);
    // Whoever comes in later belongs to the main one from their first moment.
    const late = { id: randomUUID(), name: 'Late Example' };
    await of().admit(late, 'late@example.com', me);
    assert.equal((await where(late.id)).legalCompany, first);
    await of().dismiss(late.id, me);
    assert.equal((await of().readCompany(a.id))?.name, a.name);
  });

  test('closing one that has people asks for another. When it is the main one, the one that is chosen takes its place', async () => {
    const first = await mainOne();
    assert.deepEqual(await change('legal-company', first, { open: false, people: first }), { state: 'last' });
    const second = await add('legal-company', 'Oceania');
    const third = await add('legal-company', 'Europe');
    await gives(bo.id, { legalCompany: third });
    assert.deepEqual(await change('legal-company', first, { open: false }), { state: 'asks', people: 2, teams: 0 });
    assert.deepEqual(await change('legal-company', first, { open: false, people: second }), CHANGED);
    assert.deepEqual((await of().readBelonging()).map(({ name, legalCompany }) => [name, legalCompany]), [['Amina Example', second], ['Bo Example', third], ['Eli Example', second]]);
    assert.deepEqual((await legal()).map(({ id, main, open }) => [id, main, open]), [[second, true, true], [third, false, true], [first, false, false]]);
    assert.equal((await of().readCompany(a.id))?.name, 'Oceania');
    // Also who had nothing written down has a line now that names the new one.
    assert.equal((await trying.directly(`select from belonging where company = '${a.id}' and legal_company is null`)).length, 0);
    assert.deepEqual(await lines(4), ['belonging-changed legal-company Amina Example', 'belonging-changed legal-company Eli Example', 'company-changed name', 'part-closed legal-company']);
    assert.deepEqual(await gives(bo.id, { legalCompany: first }), { state: 'closed' });
    await gives(bo.id, { legalCompany: second });
    assert.deepEqual(await change('legal-company', third, { open: false }), CHANGED);
    assert.deepEqual(await change('legal-company', second, { open: false, people: third }), { state: 'last' });
    assert.deepEqual(await change('legal-company', first, { open: true }), CHANGED);
    assert.equal(await mainOne(), second);
  });

  test('somebody is let in at the very moment in which one closes: they belong to the one that stays, and the log misses nobody', async () => {
    const pool = new Pool({ connectionString: trying.appAddress });
    const within = askWithin(pool);
    const late = (turn: string) => ({ id: randomUUID(), name: `Late ${turn}` });
    try {
      for (const main of [true, false]) {
        const [first, second] = [await mainOne(), await add('legal-company', `Next ${main}`)];
        await gives(bo.id, { legalCompany: second });
        const [closes, stays] = main ? [first, second] : [second, first];
        const comes = late(String(main));
        let admitted: Promise<unknown> | undefined;
        // Right after it was read who has to move, somebody comes in. They have a fifth of a second to do it.
        const slow = partRecords((company, work, named) => within(company, (ask) => work(async (sql, values) => {
          const found = await ask(sql, values);
          if (!admitted && sql.includes('order by name, id')) { admitted = of(two).admit(comes, `${comes.id}@example.com`, me); await new Promise((go) => { setTimeout(go, 200); }); }
          return found as never;
        }), named), a.id);
        assert.deepEqual(await slow.changePart(me, 'legal-company', closes, { open: false, people: stays }), CHANGED);
        assert.equal(await admitted, 'let-in');
        for (const { name, legalCompany } of await of().readBelonging()) assert.equal(legalCompany, stays, name);
        // They came in before the closing and were moved with a line, or after it.
        assert.deepEqual(await lines(1), [`let-in ${comes.name}`]);
        await of().dismiss(comes.id, me);
      }
    } finally { await pool.end(); }
  });

  test('two close the last two at the same moment: one is refused, one stays open, and everybody belongs to it', async () => {
    for (let turn = 0; turn < 6; turn += 1) {
      const first = await mainOne();
      const second = (await legal()).find(({ id }) => id !== first)?.id ?? await add('legal-company', 'Second');
      await gives(bo.id, { legalCompany: second });
      const both = await Promise.all([change('legal-company', first, { open: false, people: second }, one), change('legal-company', second, { open: false, people: first }, two)]);
      assert.deepEqual(both.map((is) => is?.state).sort(), ['changed', 'last']);
      const open = (await legal()).filter((is) => is.open);
      assert.deepEqual(open.map(({ main, people }) => [main, people]), [[true, 3]]);
      for (const { id } of (await legal()).filter((is) => !is.open)) await change('legal-company', id, { open: true });
    }
  });
});

test('closing the only other legal company of somebody without a line writes down where they go', async () => {
  const [first, second] = [await mainOne(), await add('legal-company', 'Second')];
  await trying.directly(`delete from belonging where person = '${bo.id}'`);
  assert.equal((await where(bo.id)).legalCompany, first);
  await change('legal-company', first, { open: false, people: second });
  assert.deepEqual(await trying.directly(`select legal_company as is from belonging where person = '${bo.id}'`), [{ is: second }]);
});

test('the main legal company gets the name of another one on the page of the settings: it is asked there too', async () => {
  await add('legal-company', 'Oceania');
  const rename = (sure?: true) => of().changeSetting(me, { setting: 'name', value: 'OCEANIA', ...(sure && { sure }) });
  assert.deepEqual(await rename(), { state: 'same-name', name: 'Oceania', open: true });
  assert.equal((await of().readCompany(a.id))?.name, a.name);
  assert.equal(await rename(true), true);
  assert.equal((await of().readCompany(a.id))?.name, 'OCEANIA');
  // It is the same act as on the page of the legal companies, and has the same line.
  const [line] = await of().readLog({ most: 1 });
  assert.deepEqual([line?.kind, line?.fields, line?.names], ['part-renamed', { part: 'legal-company', key: await mainOne() }, { key: { name: 'OCEANIA', before: a.name } }]);
});

describe('the log says which one it was', () => {
  test('by its key, with the name of today, the one from then, and for a new name the one before', async () => {
    const [old, next] = [await add('team', 'Old'), await add('team', 'Next')];
    await gives(bo.id, { team: old });
    await change('team', next, { above: old });
    await change('team', next, { above: null });
    await change('team', old, { open: false, people: next });
    await change('team', old, { name: 'Gone' });
    await change('team', next, { name: 'Now' });
    const said = (await of().readLog({ most: 8 })).reverse().map(({ kind, fields, names }) => ({ kind, fields, names }));
    const [oldThen, nextThen] = [{ name: 'Gone', then: 'Old' }, { name: 'Now', then: 'Next' }];
    assert.deepEqual(said, [
      { kind: 'part-added', fields: { part: 'team', key: next }, names: { key: nextThen } },
      { kind: 'belonging-changed', fields: { part: 'team', was: 'none', is: old }, names: { is: oldThen } },
      { kind: 'team-moved', fields: { key: next, was: 'none', is: old }, names: { key: nextThen, is: oldThen } },
      { kind: 'team-moved', fields: { key: next, was: old, is: 'none' }, names: { key: nextThen, was: oldThen } },
      { kind: 'belonging-changed', fields: { part: 'team', was: old, is: next }, names: { was: oldThen, is: nextThen } },
      { kind: 'part-closed', fields: { part: 'team', key: old }, names: { key: oldThen } },
      { kind: 'part-renamed', fields: { part: 'team', key: old }, names: { key: { name: 'Gone', before: 'Old' } } },
      { kind: 'part-renamed', fields: { part: 'team', key: next }, names: { key: { name: 'Now', before: 'Next' } } },
    ]);
    assert.equal((await of().checkLog()).broken, undefined);
  });

  test('a line with a wrong key, put in by hand, closes nothing: it stands there without a name, and so do all others with theirs', async () => {
    const team = await add('team', 'Right');
    const wrong: [string, object][] = [['part-closed', { part: 'team', key: 'no key' }], ['part-closed', { part: 'nonsense', key: team }], ['part-renamed', { part: 'team', key: randomUUID() }], ['team-moved', { key: 7, was: null, is: ['x'] }], ['belonging-changed', { part: 'place', was: 'none', is: '' }], ['part-opened', {}]];
    await byHand(async (ask) => { for (const [kind, fields] of wrong) await ask('insert into log (company, kind, fields) values ($1, $2, $3)', [a.id, kind, JSON.stringify(fields)]); });
    const said = (await of().readLog({ most: 7 })).reverse();
    assert.deepEqual(said.map(({ kind }) => kind), ['part-added', ...wrong.map(([kind]) => kind)]);
    assert.deepEqual(said.map(({ names }) => names), [{ key: { name: 'Right' } }, { key: {} }, { key: {} }, { key: {} }, { key: {}, is: {} }, { is: {} }, undefined]);
  });

  test('nothing but the key of such a one of the same company fits in there, and then the act is not done either', async () => {
    const [team, place, theirs] = [await add('team', 'Mine'), await add('place', 'Mill'), randomUUID()];
    await of(one, b).addPart(who(chen), { part: 'team', id: theirs, name: 'Theirs' });
    const before = await newest();
    const pool = new Pool({ connectionString: trying.appAddress });
    try {
      const act = actingIn(askWithin(pool), a.id);
      const writes = (fields: Record<string, string>, kind = 'part-closed') => act({ kind, who: me, ...(kind === 'belonging-changed' && { forWhom: who(bo) }), fields }, (ask) => ask("update team set name = 'Changed' where id = $1", [team]));
      for (const key of [theirs, randomUUID(), place, bo.id, 'none', 'Mine', '']) await assert.rejects(writes({ part: 'team', key }), /cannot be written into the log/, key);
      for (const fields of [{ was: theirs, is: 'none' }, { was: 'none', is: theirs }]) { await assert.rejects(writes({ part: 'team', ...fields }, 'belonging-changed'), /none of this company/); await assert.rejects(writes({ key: team, ...fields }, 'team-moved'), /none of this company/); }
      assert.deepEqual([(await teamOf(team))?.name, await newest()], ['Mine', before]);
      await writes({ part: 'team', key: team });
      assert.equal(await newest(), before + 1);
    } finally { await pool.end(); }
  });
});

test('only the first person does any of this, and only with what belongs to their company', async () => {
  const [place, team] = [await add('place', 'Mill'), await add('team', 'Team')];
  const theirs = { place: randomUUID(), team: randomUUID(), 'legal-company': randomUUID() };
  for (const part of ['place', 'team', 'legal-company'] as const) assert.deepEqual(await of(one, b).addPart(who(chen), part === 'team' ? { part, id: theirs.team, name: 'Theirs' } : { part, id: theirs[part], name: 'Theirs', follows: GB }), CHANGED);
  const before = [await newest(), JSON.stringify(await of(one, b).readParts())];
  for (const someone of [bo, chen]) {
    assert.equal(await of().addPart(who(someone), { part: 'team', id: randomUUID(), name: 'X' }), undefined);
    assert.equal(await of().changePart(who(someone), 'team', team, { name: 'X' }), undefined);
    assert.equal(await of().changeBelonging(who(someone), bo.id, { place }), undefined);
  }
  for (const part of ['place', 'team', 'legal-company'] as const) for (const what of [{ name: 'X' }, { open: false as const, people: null }]) assert.equal(await change(part, theirs[part], what), undefined);
  for (const to of [{ place: theirs.place }, { team: theirs.team }, { legalCompany: theirs['legal-company'] }]) assert.equal(await gives(bo.id, to), undefined);
  assert.equal(await gives(chen.id, { place }), undefined);
  assert.equal(await change('team', team, { above: theirs.team }), undefined);
  assert.equal(await of().addPart(me, { part: 'team', id: randomUUID(), name: 'X', above: theirs.team }), undefined);
  assert.equal(await change('place', place, { open: false, people: theirs.place }), undefined);
  assert.deepEqual([await of().zoneOf(theirs.place), await of().nameAt('team', theirs.team, new Date())], [undefined, undefined]);
  assert.deepEqual([await newest(), JSON.stringify(await of(one, b).readParts())], before);
});

test('300 teams in six levels, 200 places and 500 people: each question and each act stays quick', async (t) => {
  await trying.directly(`insert into place (company, name, country, zone) select '${a.id}', 'Place ' || i, 'GB', 'Europe/London' from generate_series(1, 200) i;
    insert into team (company, name) select '${a.id}', 'Team 1.' || i from generate_series(1, 50) i`);
  for (let level = 2; level <= 6; level += 1) await trying.directly(`insert into team (company, name, above, above_level) select company, replace(name, 'Team ${level - 1}.', 'Team ${level}.'), id, level from team where level = ${level - 1}`);
  const [root] = await trying.directly<{ id: string }>("select id from team where name = 'Team 1.1'");
  const [other] = await trying.directly<{ id: string }>("select id from team where name = 'Team 6.2'");
  await trying.directly(`with who as (insert into account (address) select 'many' || i || '@example.com' from generate_series(1, 497) i returning id, address),
    came as (insert into entry (company, account, name) select '${a.id}', id, address from who returning person) insert into belonging (company, person, team) select '${a.id}', person, '${root?.id}' from came`);
  try {
    const took: Record<string, number> = {};
    const timed = async (what: string, work: () => Promise<unknown>, is: unknown) => { const began = performance.now(); const found = await work(); took[what] = Math.round(performance.now() - began); assert.deepEqual(found, is, what); };
    await timed('everything', async () => { const { places, teams } = await of().readParts(); return [places.length, teams.length]; }, [200, 300]);
    await timed('the people', async () => (await of().readBelonging()).length, 500);
    await timed('a circle over six', () => change('team', root?.id ?? '', { above: other?.id ?? '' }), CHANGED);
    await timed('another name', () => change('team', root?.id ?? '', { name: 'TEAM 3.7' }), { state: 'same-name', name: 'Team 3.7', open: true });
    await timed('closing a team with 497 people', () => change('team', root?.id ?? '', { open: false, people: other?.id ?? '', teams: null }), CHANGED);
    t.diagnostic(JSON.stringify(took));
    for (const [what, time] of Object.entries(took)) assert.ok(time < 1500, `${what}: ${time} ms`);
  } finally { await trying.directly("delete from belonging; delete from entry where name like 'many%'; delete from account where address like 'many%'"); }
});
