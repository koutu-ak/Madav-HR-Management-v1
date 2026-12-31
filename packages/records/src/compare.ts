// Looks at what a change has really done: the shape and everything that stood in the records, before and after.
import type { Client } from 'pg';
import { LIST } from './changes.ts';
import { says, type Allowed, type Fill } from './safe.ts';
import { statementsOf } from './statements.ts';

interface Rule { name: string; is: string; columns: string[] }
interface Table { columns: Map<string, { type: string; needed: boolean; workedOut: boolean }>; rules: Rule[]; guards: string[]; triggers: string[] }
type Shape = Map<string, Table>;
/** The lines of each table, each line with its columns in the order of the shape. */
type Lines = Map<string, (string | null)[][]>;
export interface Picture { shape: Shape; lines: Lines }

const quoted = (name: string) => name.split('.').map((part) => `"${part.replaceAll('"', '""')}"`).join('.');

async function shapeOf(client: Client): Promise<Shape> {
  const shape: Shape = new Map();
  // Every table of the records, whatever schema it stands in.
  const tables = `select c.oid, c.relrowsecurity, c.relforcerowsecurity, case n.nspname when 'public' then '' else n.nspname || '.' end || c.relname as table
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p') and n.nspname <> 'information_schema' and n.nspname not like 'pg\\_%'`;
  // What closes the companies off: the switch, its force, and each rule as PostgreSQL writes it down.
  // And what refuses a change to its lines: each trigger, whether it works, and the program behind it.
  const guarded = await client.query<{ table: string; guards: string[]; triggers: string[] }>(`
    select t.table, array(select 'closed' where t.relrowsecurity union all select 'forced' where t.relforcerowsecurity
      union all select concat_ws(' ', p.polname, p.polpermissive, p.polcmd, p.polroles, pg_get_expr(p.polqual, p.polrelid), pg_get_expr(p.polwithcheck, p.polrelid)) from pg_policy p where p.polrelid = t.oid) as guards,
      array(select concat_ws(' ', pg_get_triggerdef(g.oid), g.tgenabled, md5(pg_get_functiondef(g.tgfoid))) from pg_trigger g where g.tgrelid = t.oid and not g.tgisinternal) as triggers
    from (${tables}) t order by 1`);
  for (const { table, guards, triggers } of guarded.rows) shape.set(table, { columns: new Map(), rules: [], guards, triggers });
  const columns = await client.query<{ table: string; column: string; type: string; needed: boolean; workedOut: boolean }>(`
    select t.table, a.attname as column, format_type(a.atttypid, a.atttypmod) as type, a.attnotnull as needed, a.attgenerated <> '' as "workedOut"
    from (${tables}) t join pg_attribute a on a.attrelid = t.oid
    where a.attnum > 0 and not a.attisdropped order by t.table, a.attnum`);
  for (const { table, column, ...what } of columns.rows) shape.get(table)?.columns.set(column, what);
  // That a column may not be empty stands with the column itself.
  const rules = await client.query<{ table: string; name: string; is: string; columns: string[] }>(`
    select t.table, r.conname as name, pg_get_constraintdef(r.oid) as is,
      array(select a.attname::text from pg_attribute a where a.attrelid = t.oid and a.attnum = any(r.conkey)) as columns
    from (${tables}) t join pg_constraint r on r.conrelid = t.oid where r.contype <> 'n' order by 1, 2`);
  for (const { table, ...rule } of rules.rows) shape.get(table)?.rules.push(rule);
  const unique = await client.query<{ table: string; name: string; is: string }>(`
    select t.table, i.indexrelid::regclass::text as name, pg_get_indexdef(i.indexrelid) as is
    from (${tables}) t join pg_index i on i.indrelid = t.oid
    where i.indisunique and not exists (select from pg_constraint r where r.conindid = i.indexrelid) order by 1, 2`);
  for (const { table, name, is } of unique.rows) {
    const words = new Set(statementsOf(is.slice(is.indexOf(' USING ')))[0]?.map((token) => token.is));
    const at = shape.get(table);
    at?.rules.push({ name, is, columns: [...at.columns.keys()].filter((column) => words.has(column)) });
  }
  return shape;
}

export async function pictureOf(client: Client): Promise<Picture> {
  const shape = await shapeOf(client);
  const lines: Lines = new Map();
  for (const [table, { columns }] of shape) lines.set(table, await linesOf(client, table, [...columns.keys()].map((column) => `${quoted(column)}::text`)));
  return { shape, lines };
}

async function linesOf(client: Client, table: string, columns: string[]): Promise<(string | null)[][]> {
  if (!columns.length) return [];
  return (await client.query<(string | null)[]>({ text: `select ${columns.join(', ')} from ${quoted(table)}`, rowMode: 'array' })).rows;
}

/** What the change has lost or can break, in plain words. Nothing found: an empty list. */
export async function lostSince(before: Picture, client: Client, allowed: Allowed, fills: Fill[]): Promise<string[]> {
  const reasons: string[] = [];
  const after = await shapeOf(client);
  if (!await listStands(before, after, client)) reasons.push(says.list);
  const typeOf = (name = '') => { const [table = '', column = ''] = name.split('.'); return after.get(table)?.columns.get(column)?.type; };
  for (const { column, from } of fills) {
    const type = typeOf(column);
    if (type && !fits(typeOf(from), type)) reasons.push(says.limited(column, type));
  }
  for (const [table, was] of before.shape) {
    if (table === LIST) continue;
    const is = after.get(table);
    if (!is) {
      if (!allowed.remove.has(table)) reasons.push(says.goneTable(table));
      continue;
    }
    if (was.guards.some((guard) => !is.guards.includes(guard))) reasons.push(says.open(table));
    if (was.triggers.some((one) => !is.triggers.includes(one))) reasons.push(says.guard(table));
    const kept: { column: string; at: number; read: string }[] = [];
    let broken = false;
    [...was.columns].forEach(([column, old], at) => {
      const now = is.columns.get(column);
      const name = `${table}.${column}`;
      if (!now) {
        if (!allowed.remove.has(name)) reasons.push(says.goneColumn(name));
        return;
      }
      if (now.type !== old.type && !holds(old.type, now.type)) {
        reasons.push(says.type(name, old.type, now.type));
        return;
      }
      if (now.needed && !old.needed && !allowed.rule.has(name)) broken = true;
      // A wider type can write the same value another way (1.5 and 1.50), so it is read as the old one.
      kept.push({ column, at, read: now.type === old.type ? `${quoted(column)}::text` : `${quoted(column)}::${old.type}::text` });
    });
    const known = new Set(was.rules.map(sameRule));
    broken ||= is.rules.some((rule) => !known.has(sameRule(rule)) && rule.columns.some((column) => fromBefore(was, is, column) && !allowed.rule.has(`${table}.${column}`)));
    broken ||= [...is.columns].some(([column, now]) => now.needed && now.workedOut && !was.columns.has(column));
    if (broken) reasons.push(says.rule(table));

    if (!kept.length) continue;
    const stood = (before.lines.get(table) ?? []).map((line) => kept.map(({ at }) => line[at] ?? null));
    const stands = await linesOf(client, table, kept.map(({ read }) => read));
    if (allStand(stood, stands)) continue;
    const columns = kept.filter((_, i) => !allStand(stood.map((line) => [line[i] ?? null]), stands.map((line) => [line[i] ?? null]))).map(({ column }) => `${table}.${column}`);
    reasons.push(`what stood in ${columns.length ? columns.join(' and ') : table} before is not all there afterwards. The check filled the records, ran the change and compared.`);
  }
  return reasons;
}

/** What a column holds comes from before the change: it was there, or it is worked out from what was there. */
const fromBefore = (was: Table, is: Table, column: string) => was.columns.has(column) || is.columns.get(column)?.workedOut === true;

/** The app writes one line into its list for the change itself. Nothing else there may be another. */
async function listStands(before: Picture, after: Shape, client: Client): Promise<boolean> {
  const was = before.shape.get(LIST);
  const is = after.get(LIST);
  if (!is) return !was;
  const columns = [...is.columns.keys()].map((column) => `${quoted(column)}::text`);
  const stood = before.lines.get(LIST) ?? [];
  const stands = await linesOf(client, LIST, columns);
  const same = !was || JSON.stringify([[...was.columns], was.rules]) === JSON.stringify([[...is.columns], is.rules]);
  return same && stands.length <= stood.length + 1 && allStand(stood, stands);
}

/** Whether each line is still there. What was empty may be filled now. */
function allStand(stood: (string | null)[][], stands: (string | null)[][]): boolean {
  const left = new Map<string, number>();
  for (const line of stands) left.set(JSON.stringify(line), (left.get(JSON.stringify(line)) ?? 0) + 1);
  const take = (key: string) => { const n = left.get(key) ?? 0; if (n) left.set(key, n - 1); return n > 0; };
  const changed = stood.filter((line) => !take(JSON.stringify(line)));
  return changed.every((line) => {
    if (!line.includes(null)) return false;
    const found = [...left].find(([key, n]) => n > 0 && (JSON.parse(key) as (string | null)[]).every((value, i) => line[i] === null || line[i] === value));
    return found !== undefined && take(found[0]);
  });
}

/** PostgreSQL writes a rule down with the types in it. A wider type does not make it a new rule. */
const sameRule = ({ is }: Rule) => is.replace(/::[a-z]+( [a-z]+)*(\([\d,]+\))?(\[\])?/g, '').replace(/\((\w+)\)/g, '$1');

/** Whether a type takes whatever comes from the lines. A length or a precision never does. A number without one does only from a number that is no wider. */
function fits(from: string | undefined, to: string): boolean {
  if (to.includes('(')) return false;
  if (!['smallint', 'integer', 'bigint', 'real', 'double precision'].includes(to)) return true;
  return from !== undefined && (from === to || holds(from, to));
}

/** Whether the new type holds everything the old one can hold. Only what is sure. */
function holds(from: string, to: string): boolean {
  const [, was = '', a, b] = /^([a-z ]+?)(?:\((\d+)(?:,(\d+))?\))?$/.exec(from) ?? [];
  const [, is = '', c, d] = /^([a-z ]+?)(?:\((\d+)(?:,(\d+))?\))?$/.exec(to) ?? [];
  const whole = ['smallint', 'integer', 'bigint'];
  if (whole.includes(was)) return whole.indexOf(is) > whole.indexOf(was) || (is === 'numeric' && !c);
  if (was === 'real') return is === 'double precision';
  if (was === 'text') return is === 'character varying' && !c;
  if (was === 'character varying') return is === 'text' || (is === was && (!c || (a !== undefined && Number(c) >= Number(a))));
  if (was === 'numeric') return is === was && (!c || (a !== undefined && Number(d) >= Number(b) && Number(c) - Number(d) >= Number(a) - Number(b)));
  return false;
}

/** The tables and columns nothing stands in. */
export function emptyIn({ shape, lines }: Picture): string[] {
  return [...shape].filter(([table]) => table !== LIST).flatMap(([table, { columns }]) => {
    const all = lines.get(table) ?? [];
    if (!all.length) return [`the table ${table}`];
    return [...columns.keys()].filter((_, i) => all.every((line) => line[i] === null)).map((column) => `the column ${table}.${column}`);
  });
}
