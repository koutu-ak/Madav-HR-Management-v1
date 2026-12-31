import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { after, before, beforeEach, describe, test } from 'node:test';
import { FIRST_KEEP, KEEP_WAITS, logKinds, oneOf, type Act } from '@madav-hr-management-v1/shared';
import { Pool } from 'pg';
import { askWithin, companyRecords, maybeKept, type CompanyRecords, type Within } from '../src/companies.ts';
import { openRecords, type KeptCompany, type Records } from '../src/index.ts';
import { actingIn, logRecords } from '../src/log.ts';
import { connected, daysPassed, fillLog, markedAnew, pastTheGuards, person, startLogRecords } from './log-records.ts';

let trying: Awaited<ReturnType<typeof startLogRecords>>['trying'];
let a: KeptCompany;
let b: KeptCompany;
let pool: Pool;
let within: Within;
let own: CompanyRecords;
const DAY = 86_400_000;
const amina = person(1, 'Amina Example');
const bo = person(2, 'Bo Example');
/** The kinds of later steps, as they could be. */
const kinds = {
  ...logKinds,
  'bank-account-changed': { by: 'person', forWhom: true, fields: {} },
  'rights-changed': { by: 'person', forWhom: true, fields: { role: oneOf(['hr', 'manager']) } },
} as const;

before(async () => {
  ({ trying, a, b } = await startLogRecords());
  pool = new Pool({ connectionString: trying.appAddress, max: 10, statement_timeout: 3000 });
  pool.on('error', () => undefined);
  within = askWithin(pool);
  own = companyRecords(within, a.id);
});
after(async () => {
  await pool?.end();
  await trying?.stop();
});
beforeEach(() => trying.directly(pastTheGuards('delete from log; delete from log_person; delete from log_book; delete from log_keep')));

const lines = (company = a) => trying.directly<{ number: string; kind: string }>(`select * from log where company = '${company.id}' order by number`);
const everything = (records = own) => records.readLog({ most: 1000 });
const act = (what: Act, work: Parameters<ReturnType<typeof actingIn>>[1] = async () => undefined) => actingIn(within, a.id, kinds)(what, work);

test('a line says who, what, when and for whom, with the names as they were then, the newest first', async () => {
  const from = Date.now();
  await own.signedIn(amina);
  await act({ kind: 'bank-account-changed', who: amina, forWhom: bo });
  await act({ kind: 'rights-changed', who: { ...amina, name: 'Amina Married' }, forWhom: bo, fields: { role: 'hr' } });
  const found = await everything();
  assert.deepEqual(found.map(({ at, ...line }) => line), [
    { number: 3, kind: 'rights-changed', who: 'Amina Married', forWhom: 'Bo Example', fields: { role: 'hr' } },
    { number: 2, kind: 'bank-account-changed', who: 'Amina Example', forWhom: 'Bo Example', fields: {} },
    { number: 1, kind: 'signed-in', who: 'Amina Example', fields: {} },
  ]);
  for (const { at } of found) assert.ok(at.getTime() >= from - 5 && at.getTime() <= Date.now() + 5);
  assert.deepEqual(await companyRecords(within, b.id).readLog({ most: 10 }), [], 'the other company sees none of it');
  assert.equal((await own.checkLog()).broken, undefined);
});

describe('nobody changes a line or takes one out', () => {
  const ORDERS = [
    "update log set kind = 'x'", "update log set who_name = 'Somebody' where number = 1", 'delete from log', 'delete from log where number = 1', 'delete from log where number = 2', 'truncate log cascade', 'truncate log_person cascade',
    "update log_person set name = 'x'", 'delete from log_person', 'delete from log_book', "update log_book set mark = ''", 'truncate log_book', 'truncate log_keep', 'delete from log_keep',
    "insert into log_person (company, id, name) select id, gen_random_uuid(), 'x' from company", "insert into log (company, kind) select id, 'log-removed' from company",
  ];
  for (const who of ['the role of the app', 'the owner of the tables', "PostgreSQL's superuser, as long as the guards stand"] as const) {
    test(`refused to ${who}`, async () => {
      await own.signedIn(amina);
      await own.signedIn(bo);
      const stood = await lines();
      const address = who === 'the role of the app' ? trying.appAddress : who === 'the owner of the tables' ? trying.shapeAddress : trying.address;
      await connected(address, async (client) => {
        await client.query("select set_config('madav.company', $1, false)", [a.id]);
        // Also for one who takes over records from elsewhere, where usual guards are quiet. Only a superuser can say that.
        const replicas = who.startsWith('Postgre') ? ['origin', 'replica'] : ['origin'];
        for (const role of replicas) {
          if (replicas.length > 1) await client.query(`set session_replication_role = ${role}`);
          for (const order of ORDERS) await assert.rejects(client.query(order), { code: '42501' }, `${order}, ${role}`);
        }
      });
      assert.deepEqual(await lines(), stood);
    });
  }

  test('a line that is put in past the front door gets its own number, time and mark all the same', async () => {
    await own.signedIn(amina);
    await within(a.id, (ask) => ask("insert into log (company, number, at, kind, mark) values ($1, 99, '2001-01-01', 'signed-in', 'x')", [a.id]));
    const [newest] = await everything();
    assert.equal(newest?.number, 2);
    assert.ok(Date.now() - (newest?.at.getTime() ?? 0) < 60_000);
    assert.equal((await own.checkLog()).broken, undefined);
    await assert.rejects(within(a.id, (ask) => ask("insert into log (company, kind) values ($1, 'signed-in')", [b.id])), /row-level security/);
  });

  test('one file alone writes lines, so that no act goes around the list of kinds', async () => {
    const folder = new URL('../src/', import.meta.url);
    const files = (await fs.readdir(folder)).filter((name) => name.endsWith('.ts'));
    const writes = await Promise.all(files.map(async (name) => (/into\s+(public\.)?"?log"?\b/i.test(await fs.readFile(new URL(name, folder), 'utf8')) ? [name] : [])));
    assert.deepEqual(writes.flat(), ['log.ts']);
  });
});

describe('the act and its line stand or fall together', () => {
  // What stands for the act: how long the log is kept is the one thing of a company that the app can write so far.
  const keep = () => trying.directly<{ months: number }>('select months from log_keep');
  const set = "insert into log_keep (company, months) values ($1, 36)";

  test('the act fails: no line. The line fails: no act', async () => {
    await assert.rejects(act({ kind: 'signed-in', who: amina }, async (ask) => { await ask(set, [a.id]); throw new Error('it fails'); }), /it fails/);
    await assert.rejects(act({ kind: 'signed-in', who: amina }, (ask) => ask('select 1 / 0')), /division by zero/);
    assert.deepEqual([await keep(), await lines()], [[], []]);
    await assert.rejects(act({ kind: 'no-such-kind', who: amina }, (ask) => ask(set, [a.id])), /cannot be written into the log/);
    assert.deepEqual([await keep(), await lines()], [[], []]);
  });

  test('the log cannot be written: nothing of the act is kept, and it goes well again as soon as it can', async () => {
    await trying.directly('revoke insert on log from madav_app');
    try {
      await assert.rejects(own.changeLogKeep(amina, 36), { code: '42501' });
      await assert.rejects(own.signedIn(amina), { code: '42501' });
      assert.deepEqual(await keep(), []);
    } finally { await trying.directly('grant insert on log to madav_app'); }
    assert.deepEqual(await own.changeLogKeep(amina, 36), { months: 36 });
    assert.deepEqual([await keep(), (await lines()).map(({ kind }) => kind)], [[{ months: 36 }], ['log-keep-changed']]);
  });

  test('the connection is lost in the very moment of keeping it: that it may be kept is known, and of every other fault that it is not', async () => {
    const one = new Pool({ connectionString: trying.appAddress, max: 1 });
    one.on('connect', (client) => {
      const query = client.query.bind(client) as (...what: unknown[]) => Promise<unknown>;
      // What PostgreSQL answers to the end of the work never arrives.
      Object.assign(client, { query: async (...what: unknown[]) => { const found = await query(...what); if (/^commit/.test((what[0] as { text?: string }).text ?? '')) throw new Error('Connection terminated'); return found; } });
    });
    try {
      const fault = await companyRecords(askWithin(one), a.id).signedIn(amina).then(() => assert.fail(), (is: unknown) => is);
      assert.equal(maybeKept(fault), true);
      assert.equal((await lines()).length, 1, 'here it is kept');
    } finally { await one.end(); }
    for (const work of [() => act({ kind: 'signed-in', who: amina }, (ask) => ask('select 1 / 0')), () => act({ kind: 'no-such-kind' }), () => act({ kind: 'signed-in', who: amina }, async () => { throw new Error('it fails'); })]) {
      assert.equal(maybeKept(await work().then(() => assert.fail(), (is: unknown) => is)), false);
    }
  });

  test('where the work finds that nothing is to be done, nothing is written', async () => {
    await actingIn(within, a.id)(() => undefined, async () => undefined);
    assert.deepEqual(await lines(), []);
  });
});

test('a made-up number put into every field of an act is not found in the log', async () => {
  const NUMBERS = ['84250', 'DE89 3704 0044 0532 0130 00', '4711-0815-99'];
  for (const number of NUMBERS) {
    const right: Record<string, Act> = {
      'signed-in': { kind: 'signed-in', who: amina },
      'log-keep-changed': { kind: 'log-keep-changed', who: amina, fields: { months: 12, before: 24, from: new Date().toISOString() } },
      'bank-account-changed': { kind: 'bank-account-changed', who: amina, forWhom: bo },
      'rights-changed': { kind: 'rights-changed', who: amina, forWhom: bo, fields: { role: 'hr' } },
    };
    for (const one of Object.values(right)) {
      await act(one);
      const refused: unknown[] = [
        { ...one, kind: number }, { ...one, who: { ...amina, id: number } }, { ...one, fields: { ...one.fields, value: number } }, { ...one, value: number }, { ...one, fields: { ...one.fields, [number]: 1 } },
        ...(one.forWhom ? [{ ...one, forWhom: { ...bo, id: number } }] : [{ ...one, forWhom: { ...bo, name: number } }]),
        ...Object.keys(one.fields ?? {}).flatMap((field) => [number, 84250, Number.parseInt(number, 10), [number], { is: number }].map((value) => ({ ...one, fields: { ...one.fields, [field]: value } }))),
      ];
      for (const bad of refused) await assert.rejects(act(bad as Act), (fault: Error) => /cannot be written into the log/.test(fault.message) && !fault.message.includes(number), JSON.stringify(bad));
      // A name is a text, so here the number is made unreadable, and the act still has its line.
      await act({ ...one, who: { ...amina, name: `Amina ${number}` }, ...(one.forWhom && { forWhom: { ...bo, name: number } }) });
    }
    const all = JSON.stringify([await trying.directly('select * from log'), await trying.directly('select * from log_person'), await everything()]);
    for (const part of [number, number.replace(/\D/g, ''), '84250', '3704', '0815']) assert.ok(!all.includes(part), part);
    assert.match(all, /Amina [•A-Z -]+/);
  }
  // The kind that PostgreSQL alone writes is refused to everybody else.
  await assert.rejects(act({ kind: 'log-removed', fields: { from: new Date().toISOString(), to: new Date().toISOString(), count: 84250, last: 84250, months: 84250 } }), { code: '42501' });
});

describe('the marks', () => {
  /** Does something to the lines as a superuser who takes the guards away, and says at which line the check stops. */
  const brokenBy = async (sql: string, part = 4) => {
    await trying.directly(pastTheGuards('delete from log; delete from log_person; delete from log_book'));
    for (let i = 1; i <= 10; i += 1) await act({ kind: 'bank-account-changed', who: amina, forWhom: bo });
    const records = logRecords(within, a.id, { remove: 3, check: part });
    const { broken, ...whole } = await records.checkLog();
    assert.deepEqual([broken, whole.lines, whole.newest], [undefined, 10, 10]);
    await trying.directly(pastTheGuards(sql));
    return (await records.checkLog()).broken;
  };

  test('a line changed by hand as a superuser is found, whatever of it was changed', async () => {
    for (const [column, value] of [['at', "at - interval '1 second'"], ['at', "at + interval '1 microsecond'"], ['kind', "'signed-in'"], ['fields', `'{"x": 1}'`], ['mark', "sha256('x')"],
      ['who', 'gen_random_uuid()'], ['who_name', "'Somebody'"], ['for_whom', 'null, for_whom_name = null'], ['for_whom_name', "'Somebody'"]]) {
      assert.equal(await brokenBy(`update log set ${column} = ${value} where number = 6`), 6, column);
    }
    assert.equal(await brokenBy("update log set kind = 'signed-in' where number = 10"), 10, 'the newest');
    assert.equal(await brokenBy("update log set kind = 'signed-in' where number = 1"), 1, 'the oldest');
  });

  test('a line taken out by hand is found: in the middle, the oldest, the newest, several, and all', async () => {
    for (const part of [1, 3, 4, 100]) {
      assert.equal(await brokenBy('delete from log where number = 6', part), 6);
      assert.equal(await brokenBy('delete from log where number = 1', part), 1);
      assert.equal(await brokenBy('delete from log where number = 10', part), 10);
      assert.equal(await brokenBy('delete from log where number between 3 and 8', part), 3);
      assert.equal(await brokenBy('delete from log', part), 1);
    }
  });

  test('who also moves the end or the beginning of the chain, closes the gap or puts a line in is found', async () => {
    assert.equal(await brokenBy('delete from log where number = 10; update log_book set number = 9'), 9);
    assert.equal(await brokenBy('delete from log where number <= 3; update log_book set gone = 3, gone_mark = (select mark from log where number = 4)'), 4);
    assert.equal(await brokenBy('delete from log where number = 5; update log set number = number - 1 where number > 5; update log_book set number = 9'), 5);
    assert.equal(await brokenBy("insert into log (company, number, at, kind, mark) select company, 11, now(), 'signed-in', sha256('x') from log_book"), 11);
    assert.equal(await brokenBy('delete from log_book'), 1);
  });

  test('what stands beside the lines is looked at too: the names, and how long the log is kept', async () => {
    assert.equal(await brokenBy('delete from log_person'), 1, 'the names are gone');
    assert.equal(await brokenBy(`delete from log_person where name = 'Bo Example'`), 1);
    assert.equal(await brokenBy('delete from log; delete from log_book'), 1, 'lines and book are gone, and the names still speak of them');
    assert.equal(await brokenBy(`insert into log_person (company, id, name) values ('${a.id}', gen_random_uuid(), 'Somebody')`), 11);
    const set = (months: number, days: number) => `insert into log_keep (company, months, counts_from, months_before) values ('${a.id}', ${months}, now() + interval '${days} days', 24)`;
    assert.equal(await brokenBy(set(6, -1)), 'keep', 'made shorter without a line');
    await own.changeLogKeep(amina, 12);
    assert.equal((await own.checkLog()).broken, 'keep', 'also after a right change');
    await trying.directly(pastTheGuards('delete from log; delete from log_book; delete from log_person; delete from log_keep'));
    await own.changeLogKeep(amina, 12);
    assert.equal((await own.checkLog()).broken, undefined);
    for (const by of ["counts_from = now() - interval '1 day'", 'months = 6', 'months_before = 12']) {
      const [stood] = await trying.directly<{ all: string }>('select row_to_json(k)::text as all from log_keep k');
      await trying.directly(pastTheGuards(`update log_keep set ${by}`));
      assert.equal((await own.checkLog()).broken, 'keep', by);
      await trying.directly(pastTheGuards(`delete from log_keep; insert into log_keep select * from json_populate_record(null::log_keep, '${stood?.all}')`));
      assert.equal((await own.checkLog()).broken, undefined);
    }
    await trying.directly(pastTheGuards('delete from log_keep'));
    assert.equal((await own.checkLog()).broken, 'keep', 'taken away');
    await trying.directly(pastTheGuards(`delete from log; delete from log_book; delete from log_person; ${set(6, 30)}`));
    assert.equal((await own.checkLog()).broken, 'keep', 'a kept time, and no book');
  });

  test('a time that was put into the book by hand is found, and so is what came of it', async () => {
    assert.equal(await brokenBy("update log_book set at = '2030-01-01'"), 10);
    await own.signedIn(amina);
    assert.equal((await own.checkLog()).broken, 11, 'the next line carries that time');
    await own.signedIn(amina);
    assert.equal((await own.checkLog()).broken, 11);
    assert.equal(await brokenBy("update log_book set at = at + interval '1 second'"), 10);
    assert.equal(await brokenBy("update log_book set at = at - interval '1 hour'"), 10);
  });

  test('what the check alone cannot see, as docs/reference/log.md says: only a mark kept elsewhere tells it', async () => {
    const before = async () => { await trying.directly(pastTheGuards('delete from log; delete from log_book; delete from log_person; delete from log_keep')); for (let i = 0; i < 5; i += 1) await own.signedIn(amina); return own.checkLog(); };
    for (const forged of ['delete from log where number = 5; update log_book set (number, at, mark) = (select number, at, mark from log where number = 4)', `update log set kind = 'from-nowhere' where number = 3; ${markedAnew(a.id)}`]) {
      const kept = await before();
      await trying.directly(pastTheGuards(forged));
      const now = await own.checkLog();
      assert.equal(now.broken, undefined);
      assert.notEqual(now.mark, kept.mark);
    }
  });
});

test('many acts at once keep the chain whole, and do not hold each other up for long', { timeout: 60_000 }, async (t) => {
  const others = companyRecords(within, b.id);
  const took: number[] = [];
  const begun = Date.now();
  await Promise.all(Array.from({ length: 400 }, async (_, i) => {
    const start = Date.now();
    await (i % 4 ? own : others).signedIn(person(i % 20));
    took.push(Date.now() - start);
  }));
  const all = Date.now() - begun;
  t.diagnostic(`400 acts at once, 300 of them in one company, through 10 connections: ${all} ms, ${(all / 400).toFixed(1)} ms each`);
  assert.deepEqual((await lines()).map(({ number }) => Number(number)), Array.from({ length: 300 }, (_, i) => i + 1));
  for (const one of [own, others]) assert.equal((await one.checkLog()).broken, undefined);
  assert.ok(Math.max(...took) < 10_000, `${Math.max(...took)} ms`);
  // An act that takes long writes its line at its end, and until then nobody waits for it.
  let slowly: () => void = () => undefined;
  const slow = act({ kind: 'signed-in', who: amina }, () => new Promise<void>((done) => { slowly = done; }));
  const start = Date.now();
  await own.signedIn(bo);
  assert.ok(Date.now() - start < 1000);
  slowly();
  await slow;
  // One that hangs while it holds the chain is ended by PostgreSQL, and the next one is refused in time instead of waiting for ever.
  await connected(trying.appAddress, async (client) => {
    await client.query('begin');
    await client.query("select set_config('madav.company', $1, true)", [a.id]);
    await client.query("insert into log (company, kind) values ($1, 'signed-in')", [a.id]);
    await assert.rejects(own.signedIn(amina), /statement timeout/);
    await client.query('rollback');
  });
  await own.signedIn(amina);
  assert.equal((await own.checkLog()).broken, undefined);
});

test('many lines in one act, as an import would write them, are quick enough', async (t) => {
  const start = Date.now();
  await within(a.id, (ask) => ask("insert into log (company, kind, who, who_name) select $1, 'signed-in', $2, $3 from generate_series(1, 2000)", [a.id, amina.id, amina.name]));
  t.diagnostic(`2000 lines in one act: ${Date.now() - start} ms`);
  assert.equal((await own.checkLog()).lines, 2000);
});

describe('how long the log is kept', () => {
  const DAYS = KEEP_WAITS * DAY;
  const kept = async () => { const { months, next } = await own.readLogKeep(); return [months, next?.months, next && Math.round((next.from.getTime() - Date.now()) / DAY)]; };

  test('two years at first. Longer counts at once, shorter after 30 days, and each is a line', async () => {
    assert.deepEqual(await kept(), [FIRST_KEEP, undefined, undefined]);
    await own.changeLogKeep(amina, 36);
    assert.deepEqual(await kept(), [36, undefined, undefined]);
    await own.changeLogKeep(amina, 12);
    assert.deepEqual(await kept(), [36, 12, 30]);
    const [newest, first] = await everything();
    assert.deepEqual([newest?.kind, newest?.who, newest?.fields.months, newest?.fields.before], ['log-keep-changed', 'Amina Example', 12, 36]);
    assert.ok(Math.abs(Date.parse(String(newest?.fields.from)) - Date.now() - DAYS) < 60_000);
    assert.deepEqual([first?.fields.months, first?.fields.before], [36, 24]);
    // Another word while one waits: the older wish is off, and what holds now still holds.
    await own.changeLogKeep(bo, 24);
    assert.deepEqual(await kept(), [36, 24, 30]);
    await own.changeLogKeep(bo, 24);
    assert.equal((await everything()).length, 3, 'the same again is no act');
    await own.changeLogKeep(bo, 36);
    assert.deepEqual(await kept(), [36, undefined, undefined], 'taken back');
    assert.equal((await everything()).length, 4);
    assert.deepEqual(await companyRecords(within, b.id).readLogKeep(), { months: 24 });
  });

  test('the 30 days cannot be gone around: PostgreSQL sets the day itself, for whoever asks', async () => {
    for (const address of [trying.appAddress, trying.shapeAddress]) {
      await connected(address, async (client) => {
        await client.query("select set_config('madav.company', $1, false)", [a.id]);
        await client.query("insert into log_keep (company, months, counts_from, months_before) values ($1, 6, '2001-01-01', 6) on conflict (company) do update set months = 6, counts_from = '2001-01-01', months_before = 6", [a.id]);
      });
      assert.deepEqual(await kept(), [24, 6, 30]);
    }
  });

  test('two change it at the same moment, also the very first time: the longer one is never lost, and each line says what really was before', async () => {
    for (let i = 0; i < 40; i += 1) {
      await trying.directly(pastTheGuards('delete from log; delete from log_person; delete from log_book; delete from log_keep'));
      if (i % 2) await own.changeLogKeep(amina, 36);
      const first = i % 2 ? 36 : 24;
      await Promise.all([own.changeLogKeep(amina, 60), own.changeLogKeep(bo, 12)]);
      const [second, one] = await everything();
      assert.deepEqual([one?.fields.before, second?.fields.before], [first, one?.fields.months === 60 ? 60 : first]);
      assert.deepEqual(await kept(), one?.fields.months === 60 ? [60, 12, 30] : [60, undefined, undefined]);
      assert.equal((await own.checkLog()).broken, undefined);
      // The same wish twice at once is one act: whoever waited finds that nothing is left to do.
      await trying.directly(pastTheGuards('delete from log; delete from log_person; delete from log_book; delete from log_keep'));
      await Promise.all([own.changeLogKeep(amina, 60), own.changeLogKeep(bo, 60)]);
      assert.equal((await everything()).length, 1);
    }
  });

  test('work that began before somebody else changed it goes by what holds now, not by what held then', async () => {
    await fillLog(trying, a.id, { lines: 100, days: 1000 });
    /** Begins, waits until `meanwhile` is done, and then asks. */
    const older = (meanwhile: () => Promise<unknown>, sql: string) => connected(trying.appAddress, async (client) => {
      await client.query('begin');
      await client.query("select set_config('madav.company', $1, true)", [a.id]);
      await meanwhile();
      const { rowCount } = await client.query(sql);
      await client.query('commit');
      return rowCount;
    });
    await assert.rejects(older(() => own.changeLogKeep(amina, 60), 'delete from log where number <= 5'), /only when it is older than the company keeps it/);
    await trying.directly(pastTheGuards('delete from log_keep'));
    assert.equal(await older(() => own.changeLogKeep(amina, 36), 'update log_keep set months = 24'), 1);
    assert.deepEqual(await kept(), [36, 24, 30]);
  });

  test('older lines go by the rule alone, the removal is a line, and the chain holds over it', async () => {
    await fillLog(trying, a.id, { lines: 100, days: 1000 });
    const old = (await lines()).filter((line) => (line as unknown as { at: Date }).at.getTime() < new Date().setMonth(new Date().getMonth() - 24)).length;
    assert.ok(old > 20 && old < 35);
    assert.equal((await own.checkLog()).broken, undefined);
    // One line too many, and one from the middle: refused, whoever asks.
    for (const address of [trying.appAddress, trying.shapeAddress]) {
      await connected(address, async (client) => {
        await client.query("select set_config('madav.company', $1, false)", [a.id]);
        for (const which of [`number <= ${old + 1}`, 'number between 2 and 5', 'number in (1, 3)']) await assert.rejects(client.query(`delete from log where ${which}`), /only when it is older than the company keeps it/, which);
      });
    }
    // In parts, as a very long log goes. Two copies of the app at once do no harm.
    const records = logRecords(within, a.id, { remove: 10, check: 7 });
    const went = await Promise.all([records.removeOldLines(), records.removeOldLines()]);
    assert.equal(went[0] + went[1], old);
    const { broken, lines: left } = await records.checkLog();
    assert.equal(broken, undefined);
    const removals = await own.readLog({ kind: 'log-removed', most: 50 });
    assert.equal(left, 100 - old + removals.length);
    assert.equal(removals.reduce((all, { fields }) => all + Number(fields.count), 0), old);
    assert.deepEqual([removals[0]?.fields.last, removals[0]?.fields.months, removals[0]?.who], [old, 24, undefined]);
    assert.ok(String(removals.at(-1)?.fields.from) < String(removals.at(-1)?.fields.to));
    assert.equal(await records.removeOldLines(), 0, 'nothing more, and no line about nothing');
    // A line that somebody takes out by hand behind the removal is still found, also with a false beginning of the chain.
    await trying.directly(pastTheGuards(`update log_book set gone = ${old + 1}, gone_mark = (select mark from log where number = ${old + 1}); delete from log where number = ${old + 1}`));
    assert.ok((await records.checkLog()).broken);
  });

  test('made shorter, nothing goes before the 30 days are over, and then it does', async () => {
    await fillLog(trying, a.id, { lines: 100, days: 600 });
    await own.changeLogKeep(amina, 6);
    assert.equal(await own.removeOldLines(), 0);
    await trying.directly(pastTheGuards(daysPassed(a.id)));
    assert.deepEqual(await kept(), [6, undefined, undefined]);
    const went = await own.removeOldLines();
    assert.ok(went > 60 && went < 75, String(went));
    assert.equal((await own.checkLog()).broken, undefined);
    // Everybody of whom no line speaks any more is forgotten with the lines.
    await fillLog(trying, b.id, { lines: 5, days: 3000, people: 3 });
    await trying.directly(pastTheGuards("delete from log where number > 2; update log_book set number = 2, mark = (select mark from log where number = 2)"));
    await companyRecords(within, b.id).removeOldLines();
    assert.deepEqual(await trying.directly(`select * from log_person where company = '${b.id}'`), []);
  });
});

describe('the search', () => {
  test('by person, by day, by kind, and by all of them, and one goes down line by line', async () => {
    await fillLog(trying, a.id, { lines: 2000, days: 100, people: 20 });
    const all = await everything();
    const first = all[0]?.number ?? 0;
    assert.equal(first, 2000);
    const both = [...all, ...await own.readLog({ before: all.at(-1)?.number, most: 1000 })];
    assert.deepEqual(both.map(({ number }) => number), Array.from({ length: 2000 }, (_, i) => 2000 - i));
    const from = new Date(Date.now() - 40 * DAY).toISOString();
    const to = new Date(Date.now() - 39 * DAY).toISOString();
    const isOf = (name: string) => (line: typeof both[number]) => [line.who, line.forWhom].some((one) => one?.toLowerCase().includes(name));
    const inDay = ({ at }: typeof both[number]) => at.toISOString() >= from && at.toISOString() < to;
    const rare = ({ kind }: typeof both[number]) => kind === 'bank-account-changed';
    for (const [question, right] of [
      [{ person: 'person 7' }, isOf('person 7')], [{ person: 'PERSON 1' }, isOf('person 1')], [{ from, to }, inDay], [{ kind: 'bank-account-changed' }, rare],
      [{ person: 'person 7', from, to }, (line: typeof both[number]) => isOf('person 7')(line) && inDay(line)],
      [{ person: 'person 1', kind: 'bank-account-changed' }, (line: typeof both[number]) => isOf('person 1')(line) && rare(line)],
      [{ from: new Date(Date.now() + DAY).toISOString() }, () => false], [{ to: '2001-01-01T00:00:00.000Z' }, () => false], [{ person: 'nobody' }, () => false], [{ person: '%' }, () => false], [{ person: "'" }, () => false],
    ] as const) {
      const wanted = both.filter(right);
      assert.deepEqual(await own.readLog({ ...question, most: 1000 }), wanted.slice(0, 1000), JSON.stringify(question));
      if (wanted.length > 5) assert.deepEqual(await own.readLog({ ...question, before: wanted[2]?.number, most: 2 }), wanted.slice(3, 5));
    }
  });

  test('somebody whose name has changed is found with all their lines, under either name', async () => {
    await own.signedIn({ ...amina, name: 'Amina Before' });
    await own.signedIn({ ...amina, name: 'Amina After' });
    await own.signedIn(bo);
    for (const name of ['before', 'AFTER']) assert.deepEqual((await own.readLog({ person: name, most: 10 })).map(({ who }) => who), ['Amina After', 'Amina Before']);
  });

  test('the records of the front door write and read the same log', async () => {
    const records: Records = openRecords(trying.appAddress, { onLost: () => undefined });
    try {
      await records.of(a.id).signedIn(amina);
      assert.deepEqual((await records.of(a.id).readLog({ most: 5 })).map(({ who }) => who), ['Amina Example']);
      await assert.rejects(records.of(a.id).signedIn({ id: 'x', name: 'x' }), /cannot be written into the log/);
    } finally { await records.close(); }
  });
});
