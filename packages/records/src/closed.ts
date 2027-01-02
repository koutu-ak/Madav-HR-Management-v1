// Looks whether each company is closed off from the others in the records. It goes through every table, column, key, view and function
// that PostgreSQL knows, never through a list somebody keeps. What a new table needs: docs/reference/companies.md.
import type { Client } from 'pg';
import { LIST } from './changes.ts';
import { APP_ROLE, COMPANY, NAMED_COMPANY } from './companies.ts';
import { MAKES_COMPANY } from './holds.ts';
import { NAMED_RULES } from './named.ts';

/** The few tables that belong to no company, each with its reason and its columns. Nothing of a company may stand in them. */
export const NO_COMPANY: Record<string, { why: string; columns: string[] }> = {
  greeting: { why: 'The app greets everybody with the same words, before it knows who they are.', columns: ['one', 'words'] },
  fault: { why: 'A note about the app itself: its kind, its place and a number, never what somebody typed.', columns: ['kind', 'place', 'number', 'count', 'first_time', 'last_time'] },
  alarm: { why: 'It is about the app as a whole, for those who look after it.', columns: ['kind', 'place', 'raised', 'ended'] },
  email_from_us: { why: 'An email from us that speaks of no company: about the app itself, such as an alarm, or to somebody who signs in, such as a code.', columns: ['id', 'kind', 'address', 'content', 'asked', 'state', 'ended', 'first_try', 'tries', 'doubts'] },
  // The first exception. Without it an email could wait for ever after a new start, because the app cannot list the companies: docs/reference/emails.md.
  email_turn: { why: 'Which emails wait to be sent, for the one who sends those of all companies. Of a company it holds the key and nothing more: no name, no address and no word.', columns: ['id', 'company', 'next'] },
  account: { why: 'Somebody who can sign in, by their address. One person may work for several companies, and nothing here says for which.', columns: ['id', 'address'] },
  // The second exception. The app finds with it where somebody may go in, before it knows a company: docs/reference/signing-in.md.
  account_company: { why: 'Which companies an account may enter, for the moment before one is known. Of a company it holds the key and nothing more, and PostgreSQL alone writes it.', columns: ['account', 'company'] },
  session: { why: 'Who is signed in, which is looked up before the company is known. Of a company it holds the key of the one they chose, and nothing more.', columns: ['mark', 'account', 'company', 'began', 'until'] },
  known_browser: { why: 'In which browsers an account was signed in before. It speaks of no company.', columns: ['mark', 'account', 'since'] },
  sign_in: { why: 'The code a browser has asked for, as a mark. It speaks of no company, and of the address it holds a mark alone.', columns: ['browser', 'address', 'account', 'code', 'known', 'second', 'asked', 'used'] },
  email_to_account: { why: 'To whom an email goes that speaks to somebody who has an account, as long as it waits. It speaks of no company.', columns: ['id', 'address'] },
  // The third exception. Before a company is made there is none its answers could belong to: docs/reference/setting-up.md.
  company_invitation: {
    why: 'An invitation to set up a company, and the answers of whoever does it. They are emptied the moment the company is made. Then it holds the key of that company and nothing more.',
    columns: ['mark', 'address', 'company', 'made', 'until', 'account', 'name', 'country', 'zone', 'size', 'used', 'taken_back'],
  },
  sign_in_tries: { why: 'How many codes were asked for and how many wrong ones were typed for an address, which stands here as a mark alone.', columns: ['address', 'browser', 'wrong', 'wrong_since', 'codes', 'codes_since', 'waits_until'] },
  sign_in_wrong: { why: 'How many wrong codes were typed in all. It speaks of nobody.', columns: ['quarter', 'wrong'] },
  trial_version: { why: 'It says of the whole of the records that they are a trial, and which day it is there.', columns: ['one', 'days_ahead'] },
  [LIST]: { why: 'Which changes to the shape have run. The shape is the same for every company.', columns: ['number', 'name', 'mark', 'ran'] },
};

interface Column { name: string; type: string; needed: boolean; counted: boolean }
interface Policy { name: string; permissive: boolean; plain: boolean; /** For everybody, and for taking out alone. */ goes: boolean; /** It narrows what the role of the app may make. */ makes: boolean; sees: string | null; writes: string | null }
interface Key { name: string; columns: string[]; to: string; toColumns: string[]; holds: boolean }
interface Table {
  table: string; kind: string; closed: boolean; forced: boolean; invoker: boolean;
  columns: Column[]; policies: Policy[]; unique: { name: string; columns: string[] }[]; keys: Key[]; primary: string[]; rights: { who: string; may: string }[]; rules: string[];
}

const PLACES = "n.nspname <> 'information_schema' and n.nspname not like 'pg\\_%'";
/** The names of these columns of a table, in their order. */
const names = (table: string, numbers: string) => `array(select a.attname::text from unnest(${numbers}) with ordinality u (n, i) join pg_attribute a on a.attrelid = ${table} and a.attnum = u.n order by u.i)`;
const named = (c: string, n: string) => `case ${n}.nspname when 'public' then '' else ${n}.nspname || '.' end || ${c}.relname`;

async function tablesOf(client: Pick<Client, 'query'>): Promise<Table[]> {
  const list = (sql: string) => `coalesce((select json_agg(x) from (${sql}) x), '[]')`;
  return (await client.query<Table>(`
    select ${named('c', 'n')} as table, c.relkind as kind, c.relrowsecurity as closed, c.relforcerowsecurity as forced,
      coalesce((select bool_or(o.option_value::boolean) from pg_options_to_table(c.reloptions) o where o.option_name = 'security_invoker'), false) as invoker,
      ${list(`select a.attname as name, format_type(a.atttypid, a.atttypmod) as type, a.attnotnull as needed,
          a.attidentity <> '' or exists (select from pg_attrdef d where d.adrelid = c.oid and d.adnum = a.attnum and pg_get_expr(d.adbin, d.adrelid) like '%nextval(%') as counted
        from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped order by a.attnum`)} as columns,
      ${list(`select p.polname as name, p.polpermissive as permissive, p.polcmd = '*' and p.polroles = '{0}' as plain, p.polcmd = 'd' and p.polroles = '{0}' as goes,
          not p.polpermissive and p.polcmd = 'a' and p.polroles = array[to_regrole('${APP_ROLE}')::oid] as makes,
          pg_get_expr(p.polqual, p.polrelid) as sees, pg_get_expr(p.polwithcheck, p.polrelid) as writes from pg_policy p where p.polrelid = c.oid order by 1`)} as policies,
      ${list(`select i.indexrelid::regclass::text as name, ${names('c.oid', '(i.indkey::int2[])[0:i.indnkeyatts - 1]')} as columns
        from pg_index i where i.indrelid = c.oid and (i.indisunique or i.indisexclusion) order by 1`)} as unique,
      ${list(`select r.conname as name, ${names('c.oid', 'r.conkey')} as columns, ${named('t', 'm')} as to, ${names('t.oid', 'r.confkey')} as "toColumns", r.convalidated and r.conenforced as holds
        from pg_constraint r join pg_class t on t.oid = r.confrelid join pg_namespace m on m.oid = t.relnamespace where r.contype = 'f' and r.conrelid = c.oid order by 1`)} as keys,
      coalesce((select ${names('c.oid', 'r.conkey')} from pg_constraint r where r.contype = 'p' and r.conrelid = c.oid), '{}') as primary,
      ${list(`select distinct case x.grantee when 0 then 'everybody' else x.grantee::regrole::text end as who, lower(x.privilege_type) as may
        from (select (aclexplode(c.relacl)).* union all select (aclexplode(a.attacl)).* from pg_attribute a where a.attrelid = c.oid) x where x.grantee <> c.relowner order by 1, 2`)} as rights,
      array(select w.rulename::text from pg_rewrite w where w.ev_class = c.oid and w.rulename <> '_RETURN' order by 1) as rules
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p', 'v', 'm', 'f') and ${PLACES} order by 1`)).rows;
}

/** PostgreSQL writes a rule down in its own way. So the right one is asked of PostgreSQL too, for a table with these columns. */
async function rightRule(client: Pick<Client, 'query'>, columns: string, rule: string): Promise<string> {
  await client.query(`create temporary table right_rule (${columns}); create policy right_rule on right_rule using (${rule})`);
  try {
    return (await client.query<{ is: string }>("select pg_get_expr(polqual, polrelid) as is from pg_policy where polrelid = 'pg_temp.right_rule'::regclass")).rows[0]?.is ?? '';
  } finally { await client.query('drop table pg_temp.right_rule'); }
}

/** The same for the one rule about making a company, which looks into another table. */
async function rightMaking(client: Pick<Client, 'query'>): Promise<string | undefined> {
  // It stands in for the real table under its name, so that PostgreSQL writes both down in the same words.
  await client.query(`create temporary table company (id uuid); create policy right_rule on pg_temp.company as restrictive for insert with check (${MAKES_COMPANY.rule})`);
  try {
    return (await client.query<{ is: string }>("select pg_get_expr(polwithcheck, polrelid) as is from pg_policy where polrelid = 'pg_temp.company'::regclass")).rows[0]?.is;
  } finally { await client.query('drop table pg_temp.company'); }
}

/** Every way in which one company could see, reach or notice another. Nothing found: an empty list. */
export async function openings(client: Pick<Client, 'query'>): Promise<string[]> {
  const tables = await tablesOf(client);
  const rules = { own: await rightRule(client, 'id uuid', `id = ${NAMED_COMPANY}`), of: await rightRule(client, `${COMPANY} uuid`, `${COMPANY} = ${NAMED_COMPANY}`) };
  const columns = 'id uuid, account uuid, address text, mark bytea, browser bytea, until timestamptz, since timestamptz, asked timestamptz';
  const byName = new Map<string, { sees: string; goes?: string }>();
  for (const [table, { sees, goes }] of Object.entries(NAMED_RULES)) byName.set(table, { sees: await rightRule(client, columns, sees), ...(goes !== undefined && { goes: await rightRule(client, columns, goes) }) });
  const made = tables.some(({ table }) => table === 'company_invitation') ? await rightMaking(client) : undefined;
  const wrong: string[] = [];
  for (const one of tables) {
    const say = (why: string) => { wrong.push(`${one.table}: ${why}`); };
    if (one.kind === 'v') { if (!one.invoker) say('a view that asks with the rights of its owner. It has to say "with (security_invoker = true)".'); }
    if (one.kind === 'm') say('a view that keeps a copy of its own. No rule can close that off.');
    if (one.kind === 'f') say('a table that stands somewhere else. No rule can close that off.');
    for (const rule of one.rules) say(`the rule "${rule}" does something else in the place of what is asked, with the rights of the owner.`);
    for (const { who, may } of one.rights) {
      if (who !== APP_ROLE) say(`it is opened for ${who} (${may}). Only ${APP_ROLE} may ask it.`);
      else if (!['select', 'insert', 'update', 'delete'].includes(may)) say(`${APP_ROLE} may "${may}" it. Rules do not hold there. It may read and write lines, and no more.`);
    }
    if (one.kind !== 'r' && one.kind !== 'p') continue;

    const itself = one.table === COMPANY;
    if (Object.hasOwn(NO_COMPANY, one.table)) {
      for (const key of one.keys) if (!Object.hasOwn(NO_COMPANY, key.to)) say(`it belongs to no company, and "${key.name}" points to ${key.to}, which belongs to one.`);
      const named = byName.get(one.table);
      if (named === undefined) {
        // With the key of an account one names it, and then its address, its companies and its sign-ins are there. So nobody may find a list of them.
        const points = [...one.keys.filter(({ to }) => to === 'account').flatMap(({ columns }) => columns), ...one.columns.filter(({ name }) => name === 'account').map(({ name }) => name)];
        for (const column of new Set(points)) say(`"${column}" holds the key of an account, and this table can be listed. It needs a rule of its own in packages/records/src/named.ts, by which a line is there only for who names it.`);
        continue;
      }
      if (!one.closed || !one.forced) say('row level security is not switched on and forced, so a question could list who has an account, where they work, or who is signed in.');
      const sees = one.policies.filter(({ plain, permissive, sees: is, writes }) => plain && permissive && is === named.sees && (writes === null || writes === named.sees));
      const goes = one.policies.filter(({ goes: out, permissive, sees: is }) => named.goes !== undefined && out && permissive && is === named.goes);
      if (sees.length !== 1 || goes.length !== (named.goes === undefined ? 0 : 1) || one.policies.length !== sees.length + goes.length) say('it shows more than the lines of the one that is named for this transaction, or lets more of them go than those that have run out.');
      continue;
    }
    const whose = itself ? 'id' : COMPANY;
    const column = one.columns.find(({ name }) => name === whose);
    if (!column) {
      say(`it does not say to which company it belongs. It needs the column "${COMPANY}". If it belongs to none, it is named in packages/records/src/closed.ts, with its reason.`);
      continue;
    }
    if (column.type !== 'uuid' || !column.needed) say(`"${whose}" has to be a uuid that is never empty.`);
    const points = (key: Key) => key.to === COMPANY && key.columns.join() === COMPANY && key.toColumns.join() === 'id';
    if (!itself && !one.keys.some((key) => points(key) && key.holds)) say(`"${COMPANY}" does not point to a company: "references ${COMPANY} (id)" is missing.`);

    if (!one.closed) say('row level security is not switched on, so it shows every line to everybody.');
    if (!one.forced) say('row level security is not forced, so it does not bind the owner of the table.');
    const right = itself ? rules.own : rules.of;
    if (!one.policies.some(({ permissive }) => permissive)) say('it has no rule for whose lines are seen.');
    // One that only narrows cannot let more through, whatever it says.
    for (const { name, permissive, plain, sees, writes } of one.policies) {
      if (permissive && !(plain && sees === right && (writes === null || writes === right))) say(`the rule "${name}" lets more through than the lines of the company that is named.`);
    }

    // Whoever may make a company could otherwise make as many as they like, with no invitation.
    if (itself && one.rights.some(({ who, may }) => who === APP_ROLE && may === 'insert') && !one.policies.some(({ makes, writes }) => makes && writes === made)) say(`${APP_ROLE} may make a company, and no rule asks for an invitation that holds.`);

    for (const { name, columns } of one.unique) if (!columns.includes(whose)) say(`"${name}" allows a value once among all companies, so one learns what another has. "${whose}" belongs into it.`);
    for (const key of one.keys) {
      if (Object.hasOwn(NO_COMPANY, key.to) || points(key)) continue;
      const at = key.columns.indexOf(COMPANY);
      if (key.to === COMPANY || itself || at < 0 || key.toColumns[at] !== COMPANY) say(`"${key.name}" can point to a line of another company. The key has to carry "${COMPANY}" on both sides.`);
      else if (!key.holds) say(`"${key.name}" is not held for every line.`);
    }
    for (const { name, type, counted } of one.columns) {
      if (counted) say(`"${name}" is counted for all companies together, so one learns how much the others write. A key is "uuid default gen_random_uuid()".`);
      if (/^uuid\b/.test(type) && name !== whose && !one.primary.includes(name) && !one.keys.some(({ columns }) => columns.includes(name))) say(`"${name}" looks like the key of another line, and PostgreSQL does not hold it to the same company. It needs a "foreign key (${COMPANY}, ${name})".`);
    }
  }
  const functions = await client.query<{ name: string }>(`select p.oid::regprocedure::text as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where ${PLACES} and (p.prosecdef or p.proleakproof or p.proconfig is not null) order by 1`);
  for (const { name } of functions.rows) wrong.push(`${name}: a function that works with the rights of its owner, before the rules, or with settings of its own. It could step around them.`);
  const large = await client.query<{ there: boolean }>('select exists (select from pg_largeobject_metadata) as there');
  if (large.rows[0]?.there) wrong.push('a large object: it says for no company whose it is, and no rule can close it off. A file comes with its own step.');
  return wrong;
}

/** Columns of the tables that belong to no company and are not named with them. Somebody has to say that nothing of a company stands there. */
export async function unnamed(client: Pick<Client, 'query'>): Promise<string[]> {
  return (await tablesOf(client)).flatMap(({ table, columns }) => (Object.hasOwn(NO_COMPANY, table) ? columns.filter(({ name }) => !NO_COMPANY[table]?.columns.includes(name)).map(({ name }) => `${table}.${name}`) : []));
}
