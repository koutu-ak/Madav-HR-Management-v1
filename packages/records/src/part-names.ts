// What places, teams and legal companies are called, and what they were called before: docs/reference/places-and-teams.md.
import type { CompanyPart } from '@madav-hr-management-v1/shared';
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
