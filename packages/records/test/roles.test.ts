import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { openRecords, startTryingRecords } from '../src/index.ts';

test('the orders in docs/reference/records.md make the two roles as the app needs them', async () => {
  const page = await fs.readFile(fileURLToPath(new URL('../../../docs/reference/records.md', import.meta.url)), 'utf8');
  const orders = /```sql\n(create role madav_app [^]*?)```/.exec(page)?.[1] ?? '';
  const trying = await startTryingRecords();
  const records = openRecords(trying.appAddress, { onLost: () => undefined, shapeAddress: trying.shapeAddress });
  try {
    await trying.directly('drop owned by madav_shape, madav_app; drop role madav_shape, madav_app');
    await trying.directly(orders.replace(/'choose-[a-z]+'/g, "'for-trying-only'"));
    assert.deepEqual(await records.stepsAround(), []);
    assert.ok((await records.shape()).length >= 3);
    assert.deepEqual(await records.stepsAround(), []);
    const [one, two] = await trying.companies();
    assert.ok(one && two);
    assert.deepEqual([await records.of(one.id).readCompany(one.id), await records.of(one.id).readCompany(two.id)], [one, undefined]);
    // The app reads the list of the changes, and writes nothing there.
    assert.ok((await records.changes()).every(({ ran }) => ran));
    assert.deepEqual(await trying.directly("select has_table_privilege('madav_app', 'shape_changes', 'insert, update, delete, truncate') as may"), [{ may: false }]);
  } finally {
    await records.close();
    await trying.stop();
  }
});

test('records for trying from before there were two roles: their tables go over to the owner, and what stood there stays', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-older-'));
  try {
    const before = await startTryingRecords(folder);
    try {
      const older = openRecords(before.address, { onLost: () => undefined });
      try { await older.shape(); await older.changeGreeting('Kept.'); } finally { await older.close(); }
      // As the version before left them: the superuser owns all, and there is no other role.
      await before.directly('reassign owned by madav_shape to trying; drop owned by madav_shape, madav_app; drop table company; delete from shape_changes where number > 2; drop role madav_shape, madav_app');
    } finally { await before.stop(); }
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
