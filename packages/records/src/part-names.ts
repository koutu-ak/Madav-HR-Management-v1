// What places, teams and legal companies are called, and what they were called before: docs/reference/places-and-teams.md.
import { logKinds, NO_KEY, plainName, type CompanyPart, type KindOfAct, type LogNames, type SameName } from '@madav-hr-management-v1/shared';
import type { Ask } from './faults.ts';

/** The table of each, and the column that points to one of it. These names are ours: no value of anybody stands in the text of a question. */
export const TABLE = { place: 'place', team: 'team', 'legal-company': 'legal_company' } as const satisfies Record<CompanyPart, string>;

/** Keeps the name that is over. A part of every act that gives another one, before it does. */
export async function keepOldName(ask: Ask, company: string, part: CompanyPart, id: string): Promise<void> {
  await ask(`insert into old_name (company, ${TABLE[part]}, name, until) select $1, id, name, clock_timestamp() from ${TABLE[part]} where id = $2`, [company, id]);
}

/** What it was called at this moment. Undefined: there is none of this key. */
export const nameThen = async (ask: Ask, part: CompanyPart, id: string, when: Date): Promise<string | undefined> => (
  await ask<{ name: string }>(`select coalesce((select name from old_name where ${TABLE[part]} = one.id and until > $2 order by until limit 1), name) as name from ${TABLE[part]} one where id = $1`, [id, when]))[0]?.name;

/** Another one that is called so, whatever the capitals, blanks and accents, an open one first. */
export async function sameName(ask: Ask, part: CompanyPart, name: string, but: string): Promise<SameName | undefined> {
  const wanted = plainName(name);
  const all = (await ask<{ name: string; open: boolean }>(`select name, closed is null as open from ${TABLE[part]} where id <> $1`, [but])).filter((one) => plainName(one.name) === wanted);
  const found = all.find(({ open }) => open) ?? all[0];
  return found && { state: 'same-name', name: found.name, open: found.open };
}

// ── What a line of the log points to ──

/** The kinds of act that carry a key, and in which fields. */
const pointing = Object.entries<KindOfAct>(logKinds).filter(([, { fields }]) => Object.values(fields).some(({ points }) => points !== undefined)).map(([kind]) => kind);

/** Looks whether every key that a line carries is that of a place, a team or a legal company of this very company. PostgreSQL cannot hold a key inside a field, so nothing is written without this. */
export async function keysStand(ask: Ask, kind: KindOfAct, fields: Record<string, string | number>, seen: Set<string>): Promise<boolean> {
  for (const [name, { points }] of Object.entries(kind.fields)) {
    const [key, part] = [fields[name], points === 'part' ? fields.part as CompanyPart : points];
    if (part === undefined || key === NO_KEY || seen.has(`${part} ${key}`)) continue;
    if (!(await ask(`select from ${TABLE[part]} where id = $1`, [key])).length) return false;
    seen.add(`${part} ${key}`);
  }
  return true;
}

/**
 * What the keys of these lines point to, by the number of the line. A key is compared as a text: a line that somebody has put in by hand, with whatever in the place of a key, stays one line without a name, and the log opens.
 * The time of a line is compared in PostgreSQL: here it would lose its last digits.
 */
export async function namesIn(ask: Ask, numbers: string[]): Promise<Map<string, LogNames>> {
  const named = (part: CompanyPart) => `select id, name from ${TABLE[part]} where k.part = '${part}' and id::text = k.key`;
  const old = "(case k.part when 'place' then place when 'team' then team else legal_company end)::text = k.key";
  const found = await ask<{ number: string; field: string; name: string | null; then: string | null; before: string | null }>(`select l.number, k.field, now.name, coalesce(held.name, now.name) as then, before.name as before
    from (select * from log where number = any ($1::bigint[]) and kind = any ($2)) l
    cross join lateral (select field, case l.kind when 'team-moved' then 'team' else l.fields->>'part' end as part, nullif(l.fields->>field, '${NO_KEY}') as key from unnest(array['key', 'was', 'is']) field) k
    left join lateral (${named('place')} union all ${named('team')} union all ${named('legal-company')}) now on true
    left join lateral (select name from old_name where ${old} and until > l.at order by until limit 1) held on true
    left join lateral (select name from old_name where l.kind = 'part-renamed' and ${old} and until <= l.at order by until desc limit 1) before on true
    where k.key is not null`, [numbers, pointing]);
  const all = new Map<string, LogNames>();
  for (const { number, field, name, then, before } of found) all.set(number, { ...all.get(number), [field]: name === null ? {} : { name, ...(then !== null && then !== name && { then }), ...(before !== null && { before }) } });
  return all;
}
