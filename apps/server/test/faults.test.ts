import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import type { KeptAlarm, KeptFault } from '@madav-hr-management-v1/records';
import { faultNumber } from '@madav-hr-management-v1/shared';
import { keepAlarms, type Alarm } from '../src/alarms.ts';
import { noted, openApp } from '../src/answering.ts';
import { keepFaults } from '../src/faults.ts';
import { openLog } from '../src/log.ts';
import { askReached, watchRecords } from '../src/watching.ts';

const TYPED = 'Amina Example earns 84250';

/** Records that can be taken away with a word, and a log that is kept. */
function stand() {
  const state = { away: false, notes: [] as KeptFault[], alarms: new Map<string, KeptAlarm>(), asked: 0 };
  const ask = async () => { state.asked += 1; await wait(1); if (state.away) throw new Error(TYPED); };
  const lines: string[] = [];
  return {
    state,
    lines,
    log: openLog(true, (text) => { lines.push(text); }),
    records: {
      async addFaults(faults: KeptFault[]) { await ask(); state.notes.push(...faults); },
      async readFaults() {
        await ask();
        const all = new Map<string, KeptFault>();
        for (const one of state.notes) { const key = `${one.kind} ${one.place}`; all.set(key, { ...one, count: one.count + (all.get(key)?.count ?? 0) }); }
        return [...all.values()];
      },
      async raiseAlarm(one: KeptAlarm) { await ask(); const key = `${one.kind} ${one.place}`; if (state.alarms.has(key)) return false; state.alarms.set(key, one); return true; },
      async endAlarm(kind: string, place: string) { await ask(); state.alarms.delete(`${kind} ${place}`); },
      async readAlarms() { await ask(); return [...state.alarms.values()]; },
      reached: ask,
    },
  };
}
const until = async (holds: () => boolean) => { for (let i = 0; i < 400 && !holds(); i += 1) await wait(5); assert.ok(holds()); };

test('a thousand times the same fault, all at once and in between: one note with the right count, and one line in the log', async () => {
  const { records, log, lines, state } = stand();
  const faults = keepFaults(records, log);
  for (let i = 0; i < 1000; i += 1) {
    assert.equal(faults.report(new Error(`${TYPED} ${i}`), 'server'), faultNumber('program-broken', 'server'));
    if (i % 100 === 0) await wait(1);
  }
  const { faults: all, whole } = await faults.all();
  assert.equal(whole, true);
  assert.deepEqual(all.map(({ kind, place, count }) => [kind, place, count]), [['program-broken', 'server', 1000]]);
  assert.ok(state.asked < 60, 'what comes together is written together');
  assert.equal(lines.length, 1);
});

test('while the records are away the notes are held, and they are written once the records are back', async () => {
  const { records, log, state, lines } = stand();
  state.away = true;
  const faults = keepFaults(records, log, { pause: 5 });
  for (let i = 0; i < 10; i += 1) { faults.report(new Error(TYPED), 'server'); await wait(2); }
  const held = await faults.all();
  assert.equal(held.whole, false);
  assert.deepEqual(held.faults.map(({ count }) => count), [10]);
  assert.deepEqual(state.notes, []);
  state.away = false;
  await until(() => state.notes.length > 0);
  assert.deepEqual((await faults.all()).faults.map(({ count }) => count), [10]);
  assert.equal(lines.filter((line) => line.includes('wait until the records')).length, 1);
  assert.ok(!lines.join('').includes('Amina'));
});

test('without room for more notes the app works on: the ones that are there are still counted', async () => {
  const { records, log, state } = stand();
  state.away = true;
  const faults = keepFaults(records, log, { most: 2, pause: 60_000 });
  for (const place of ['server', 'shape', 'records', 'server']) assert.match(faults.report(new Error(TYPED), place), /^\d{6}$/);
  assert.deepEqual(faults.held().map(({ place, count }) => [place, count]), [['server', 2], ['shape', 1]]);
  await wait(20);
  assert.equal(faults.held().length, 2);
  for (let i = 0; i < 20; i += 1) { faults.report(new Error(TYPED), 'server'); await wait(1); }
  assert.equal(state.asked, 1, 'they are left alone until the pause is over');
  await faults.close();
});

test('a place the app does not have is written down as "elsewhere"', async () => {
  const { records, log } = stand();
  const faults = keepFaults(records, log);
  faults.addPlace('/api/people/:id');
  for (const place of [TYPED, `/api/people/${TYPED}`, `screen ${TYPED}`, '/api/people/:id', 'screen home']) faults.note('program-broken', place);
  const { faults: all } = await faults.all();
  assert.deepEqual(all.map(({ place, count }) => [place, count]).sort(), [['/api/people/:id', 1], ['elsewhere', 3], ['screen home', 1]]);
});

test('a door that breaks answers with a number alone, and what was asked wrongly is no fault', async () => {
  const { records, log, lines } = stand();
  const faults = keepFaults(records, log);
  const app = openApp(faults);
  app.get('/api/people/:name', async () => { throw new Error(TYPED); });
  app.get('/api/held', async (request, reply) => { noted(faults, request, reply)(new Error(TYPED)); return { fine: true }; });
  app.get('/api/twice', (request, reply) => { reply.send('a'); reply.send('b'); });
  app.get('/api/null', async () => { throw null; });
  app.post('/api/told', async () => 'told');
  try {
    const broken = await app.inject(`/api/people/${encodeURIComponent(TYPED)}?pay=84250`);
    assert.equal(broken.statusCode, 500);
    assert.deepEqual(broken.json(), { state: 'fault' });
    assert.equal(broken.headers['fault-number'], faultNumber('program-broken', '/api/people/:name'));
    assert.equal((await app.inject('/api/held')).headers['fault-number'], faultNumber('program-broken', '/api/held'));
    await app.inject('/api/twice?name=Amina%20Example');
    const nothing = await app.inject('/api/null');
    assert.deepEqual([nothing.statusCode, nothing.headers['fault-number']], [500, faultNumber('program-broken', '/api/null')]);
    const { faults: before } = await faults.all();
    assert.deepEqual(before.map(({ place }) => place).sort(), ['/api/held', '/api/null', '/api/people/:name', 'server']);
    for (const wrong of [
      await app.inject({ method: 'POST', url: '/api/told', headers: { 'content-type': 'application/json' }, payload: `{"name": Amina Example` }),
      await app.inject('/api/people/Amina%E0%A4%A'),
      await app.inject({ method: 'POST', url: '/api/told', headers: { 'content-type': 'text/amina' }, payload: TYPED }),
    ]) {
      assert.ok(wrong.statusCode >= 400 && wrong.statusCode < 500, String(wrong.statusCode));
      assert.doesNotMatch(wrong.body, /amina|84250/i);
      assert.equal(wrong.headers['fault-number'], undefined);
    }
    assert.deepEqual((await faults.all()).faults, before);
    assert.doesNotMatch(JSON.stringify(before) + lines.join(''), /amina|84250/i);
  } finally { await app.close(); }
});

test('an alarm is told once a case, and again only when it was over', async () => {
  const { records, log } = stand();
  const told: Alarm[] = [];
  const alarms = keepAlarms(records, log, (alarm) => { told.push(alarm); throw new Error('the sending is broken'); });
  await Promise.all(Array.from({ length: 20 }, () => alarms.raise('backup-failed', 'records')));
  await alarms.raise('information-at-risk', 'records');
  assert.deepEqual(told.map(({ kind }) => kind), ['backup-failed', 'information-at-risk']);
  assert.deepEqual((await alarms.going()).map(({ kind }) => kind), ['backup-failed', 'information-at-risk']);

  // The app is started anew, and the case still goes on.
  const again: Alarm[] = [];
  const after = keepAlarms(records, log, (alarm) => { again.push(alarm); });
  await after.raise('backup-failed', 'records');
  assert.deepEqual(again, []);
  await after.end('backup-failed', 'records');
  assert.deepEqual((await after.going()).map(({ kind }) => kind), ['information-at-risk']);
  await after.raise('backup-failed', 'records');
  assert.equal(again.length, 1);
});

test('an alarm raised while the records are away is told at once, and its end and its beginning are written later', async () => {
  const { records, log, state } = stand();
  const told: Alarm[] = [];
  const alarms = keepAlarms(records, log, (alarm) => { told.push(alarm); });
  state.away = true;
  await alarms.raise('backup-failed', 'records');
  await alarms.raise('backup-failed', 'records');
  assert.equal(told.length, 1);
  assert.deepEqual(alarms.own().map(({ kind }) => kind), ['backup-failed']);
  state.away = false;
  await alarms.end('app-down', 'records');
  assert.deepEqual([...state.alarms.keys()], ['backup-failed records']);
  state.away = true;
  await alarms.end('backup-failed', 'records');
  state.away = false;
  assert.deepEqual(await alarms.going(), [], 'it is over, also before the records know it');
  await alarms.raise('backup-failed', 'records');
  assert.equal(told.length, 2, 'the next case is a new one');
});

test('two copies on the same records: what one ends the other shows no more, and its next raise is a new case', async () => {
  const { records, log, state } = stand();
  const told: string[] = [];
  const a = keepAlarms(records, log, () => { told.push('a'); });
  const b = keepAlarms(records, log, () => { told.push('b'); });
  await a.raise('backup-failed', 'records');
  await b.raise('backup-failed', 'records');
  assert.deepEqual(told, ['a']);
  await b.end('backup-failed', 'records');
  await a.raise('backup-failed', 'records');
  await a.raise('backup-failed', 'records');
  assert.deepEqual(told, ['a', 'a'], 'raised anew without anybody looking in between');
  await b.end('backup-failed', 'records');
  assert.deepEqual(await a.going(), []);
  assert.deepEqual(a.own(), [], 'also not from its own memory');
  await a.raise('backup-failed', 'records');
  assert.deepEqual(told, ['a', 'a', 'a']);

  // Ended by the other copy, and raised anew while the records are away: it is told once they say that it is a new case.
  await b.end('backup-failed', 'records');
  state.away = true;
  await a.raise('backup-failed', 'records');
  await a.raise('backup-failed', 'records');
  assert.equal(told.length, 3);
  state.away = false;
  await a.raise('information-at-risk', 'records');
  assert.equal(told.length, 5);
  assert.deepEqual((await a.going()).map(({ kind }) => kind), ['backup-failed', 'information-at-risk']);

  // The same case still going on is not told again, however the records come and go.
  state.away = true;
  await a.raise('backup-failed', 'records');
  state.away = false;
  await a.raise('backup-failed', 'records');
  assert.equal(told.length, 5);
});

test('a sender that fails later stops nothing, and that is written down', async () => {
  const { records, log, lines } = stand();
  const loose: unknown[] = [];
  const hear = (fault: unknown) => { loose.push(fault); };
  process.on('unhandledRejection', hear);
  try {
    const alarms = keepAlarms(records, log, async () => { await wait(5); throw new Error(TYPED); });
    await alarms.raise('backup-failed', 'records');
    await until(() => lines.some((line) => line.includes('could not be told')));
    await wait(10);
  } finally { process.off('unhandledRejection', hear); }
  assert.deepEqual(loose, []);
  assert.doesNotMatch(lines.join(''), /Amina/);
});

test('records that are away are written down, are an alarm when it lasts, and it is over when they are back', async () => {
  const { records, log, state, lines } = stand();
  const faults = keepFaults(records, log);
  const told: Alarm[] = [];
  const alarms = keepAlarms(records, log, (alarm) => { told.push(alarm); });
  await records.raiseAlarm({ kind: 'app-down', place: 'records', since: new Date() });   // left by the time before this start
  const stop = watchRecords(records, { faults, alarms, log }, { every: 5, alarmAfter: 60 });
  await until(() => state.alarms.size === 0);
  state.away = true;
  await until(() => faults.held().length > 0);
  assert.equal(told.length, 0, 'a moment is no alarm');
  await until(() => told.length > 0);
  await wait(50);
  assert.deepEqual(told.map(({ kind, place }) => [kind, place]), [['app-down', 'records']]);
  state.away = false;
  await until(() => lines.some((line) => line.includes('are reached again')) && alarms.own().length === 0);
  stop();
  await wait(20);
  const { asked } = state;
  await wait(30);
  assert.equal(state.asked, asked, 'nothing is asked after the app is stopped');
  await faults.close();
});

test('many machines that ask whether the records are there share one question', async () => {
  const { records, state } = stand();
  const isReached = askReached(records, 20);
  assert.deepEqual(new Set(await Promise.all(Array.from({ length: 50 }, isReached))), new Set([true]));
  assert.equal(state.asked, 1);
  state.away = true;
  await wait(30);
  assert.equal(await isReached(), false);
});
