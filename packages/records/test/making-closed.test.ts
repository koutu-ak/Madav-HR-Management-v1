// The one rule by which the app may make a company: a change may say it in these words alone, and the check of the closed-off tables misses it where it is not there.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { openings, unnamed } from '../src/closed.ts';
import { MAKES_COMPANY } from '../src/holds.ts';
import { allowedIn, readingOf } from '../src/safe.ts';
import { startClosedRecords } from './closed-records.ts';

let records: Awaited<ReturnType<typeof startClosedRecords>>;
before(async () => { records = await startClosedRecords(); });
after(() => records?.trying.stop());

const RIGHT = `create policy p on company as restrictive for insert to madav_app with check (${MAKES_COMPANY.rule});`;
const reasons = (sql: string) => { const change = { number: 99, name: 'x', file: '0099-x.sql', sql, mark: '' } as Parameters<typeof readingOf>[0]; return readingOf(change, allowedIn(change, []).allowed); };

test('a change may say the rule in these words, and in no other', () => {
  assert.deepEqual(reasons(RIGHT), []);
  for (const wrong of [
    RIGHT.replace('restrictive', 'permissive'), RIGHT.replace('for insert', 'for all'), RIGHT.replace('to madav_app', 'to public'), RIGHT.replace('with check', 'using'), RIGHT.replace('on company as', 'on entry as'),
    RIGHT.replace('i.used is null and ', ''), RIGHT.replace('i.until > now()', 'true'), RIGHT.replace('));', ') or true);'),
  ]) { assert.notEqual(wrong, RIGHT); assert.equal(reasons(wrong).length, 1, wrong); }
});

test('without the rule, or with a looser one, the check says that the app could make a company by itself', async () => {
  const says = /^company: madav_app may make a company, and no rule asks for an invitation that holds\.$/;
  for (const sql of ['drop policy by_invitation on company', `drop policy by_invitation on company; ${RIGHT.replace('i.used is null and ', '')}`, `drop policy by_invitation on company; ${RIGHT.replace('to madav_app', 'to madav_shape')}`]) {
    const found = await records.meanwhile(sql, openings);
    assert.equal(found.length, 1, sql);
    assert.match(found[0] ?? '', says);
  }
  assert.deepEqual(await records.meanwhile(`drop policy by_invitation on company; ${RIGHT}`, openings), []);
});

test('the invitations cannot be listed, and a column more, or a looser rule, is red', async () => {
  assert.deepEqual(await records.meanwhile('alter table company_invitation add column note text', unnamed), ['company_invitation.note']);
  for (const sql of ['alter table company_invitation disable row level security', 'create policy more on company_invitation using (true)', "drop policy run_out on company_invitation; create policy run_out on company_invitation for delete using (true)"]) assert.match((await records.meanwhile(sql, openings)).join(), /company_invitation: /, sql);
});
