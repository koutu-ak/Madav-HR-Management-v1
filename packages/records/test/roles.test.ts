import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';
import { ChangeFault, readChanges, runChanges } from '../src/changes.ts';
import { openRecords, startTryingRecords } from '../src/index.ts';
import { asRole } from '../src/trying.ts';

/** The shape of the version before there were two roles. */
const before = async () => (await readChanges()).slice(0, 2);
const NO_ROLES = 'drop owned by madav_shape, madav_app; drop role madav_shape, madav_app';

test('the orders in docs/reference/records.md, given by an owner who is no superuser: the app before goes on, and the new one is closed off', async () => {
  const page = await fs.readFile(fileURLToPath(new URL('../../../docs/reference/records.md', import.meta.url)), 'utf8');
  const order = /```sql\n\s*(create role madav_app [^]*?)```/.exec(page)?.[1] ?? '';
  const trying = await startTryingRecords();
  try {
    // As at a hosting service: records of their own, whose owner may make roles and is nothing more.
    await trying.directly(NO_ROLES);
    await trying.directly("create role trying_owner login createrole password 'for-trying-only'");
    await trying.directly('create database trying_hosted owner trying_owner');
    const hosted = Object.assign(new URL(trying.address), { pathname: '/trying_hosted' }).href;
    const owner = asRole(hosted, 'trying_owner');
    await runChanges(owner, await before());

    // The app before asks as the owner, all the time.
    const older = openRecords(owner, { onLost: () => undefined });
    const newer = openRecords(asRole(hosted, 'madav_app'), { onLost: () => undefined, shapeAddress: owner });
    const superuser = new Client({ connectionString: hosted });
    try {
      await superuser.connect();
      assert.deepEqual((await superuser.query("select rolsuper, rolbypassrls from pg_roles where rolname = 'trying_owner'")).rows, [{ rolsuper: false, rolbypassrls: false }]);
      await older.changeGreeting('Hello.');
      let asked = 0;
      let going = true;
      const asking = (async () => { while (going) { assert.equal(await older.readGreeting(), 'Hello.'); await older.readFaults(1); asked += 1; } })();

      const client = new Client({ connectionString: owner });
      await client.connect();
      try { await client.query(order.replace('choose-one', 'for-trying-only').replace('database postgres', 'database trying_hosted')); } finally { await client.end(); }
      assert.deepEqual(await newer.stepsAround(), []);
      assert.equal(await newer.mayMakeTemporary(), false);
      assert.ok((await newer.shape()).includes('0003-companies.sql'));
      going = false;
      await asking;
      assert.ok(asked > 0);
      assert.deepEqual([await older.readGreeting(), await newer.readGreeting()], ['Hello.', 'Hello.']);
      await older.addFaults([{ kind: 'records-busy', place: 'records', number: '482913', count: 1, first: new Date(), last: new Date() }]);
      assert.equal((await newer.readFaults(1)).length, 1);

      assert.deepEqual(await newer.stepsAround(), []);
      const [one, two] = (await superuser.query<{ id: string; name: string }>("insert into company (name) values ('One'), ('Two') returning id, name")).rows;
      assert.ok(one && two);
      assert.deepEqual([await newer.of(one.id).readCompany(one.id), await newer.of(one.id).readCompany(two.id)], [one, undefined]);
      assert.match((await older.stepsAround()).join(), /it owns tables/, 'the owner is never the one the app asks with');
      // The app reads the list of the changes, and writes nothing there.
      assert.ok((await newer.changes()).every(({ ran }) => ran));
      assert.deepEqual((await superuser.query("select has_table_privilege('madav_app', 'shape_changes', 'insert, update, delete, truncate') as may")).rows, [{ may: false }]);
    } finally { await superuser.end(); await older.close(); await newer.close(); }
  } finally { await trying.stop(); }
});

test('records for trying from before there were two roles: their tables go over to the owner, and what stood there stays', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-older-'));
  try {
    const old = await startTryingRecords(folder);
    try {
      await old.directly(NO_ROLES);
      await runChanges(old.address, await before());
      await old.directly("insert into greeting (words) values ('Kept.')");
    } finally { await old.stop(); }
    const now = await startTryingRecords(folder);
    const records = openRecords(now.appAddress, { onLost: () => undefined, shapeAddress: now.shapeAddress });
    try {
      assert.equal((await records.shape())[0], '0003-companies.sql');
      assert.equal(await records.readGreeting(), 'Kept.');
      assert.deepEqual((await now.companies()).map(({ name }) => name), ['Paper Lantern Bakery', 'Seven Kites Travel']);
      assert.deepEqual(await now.companies(), await now.companies(), 'they are put in once');
    } finally { await records.close(); await now.stop(); }
  } finally { await fs.rm(folder, { recursive: true, force: true }); }
});

test('the role of the app may not change the shape: the changes that wait are named, and the setting, and it is quiet when none waits', async () => {
  const trying = await startTryingRecords();
  const files = (await readChanges()).map(({ file }) => file);
  const waits = async (from: number) => {
    const fault = await runChanges(trying.appAddress, await readChanges()).then(() => assert.fail('nothing waited'), (one: unknown) => one);
    assert.ok(fault instanceof ChangeFault && !fault.again, String(fault));
    assert.equal(fault.file, files[from]);
    for (const file of files.slice(from)) assert.ok(fault.plain.includes(file), file);
    for (const file of files.slice(0, from)) assert.ok(!fault.plain.includes(file), file);
    assert.match(fault.plain, /The setting SHAPE_DATABASE_URL names the one that may/);
  };
  try {
    await waits(0);   // empty records
    // Records of the version before, whose list this role may not even read.
    await trying.directly("alter schema public rename to trying_empty; create schema public; grant usage on schema public to public");
    await runChanges(trying.address, await before());
    await trying.directly('revoke all on shape_changes from madav_app');
    await waits(2);
    await runChanges(trying.address, await before());   // the owner of this version has run once, and opened the list
    await waits(2);
    await runChanges(trying.address, await readChanges());
    assert.deepEqual(await runChanges(trying.appAddress, await readChanges()), []);
  } finally { await trying.stop(); }
});
