// The made-up companies and people, for `npm start` and for the trial version. Nobody here is real.
import { randomBytes } from 'node:crypto';
import type { Ask } from './faults.ts';
import { HOLDS } from './holds.ts';
import { putInvitation } from './invitations.ts';
import { nameNow } from './named.ts';
import { putBelonging, putPart, type PartToAdd } from './parts.ts';
import { addSettings, makeCompany, useUp, type FollowsCountry } from './set-up.ts';
import { nextDone } from './settings.ts';
import { letIn } from './sign-in.ts';

export interface MadeUpPerson {
  id: string;
  name: string;
  /** Where they get emails. They sign in with it. */
  address: string;
}
export interface MadeUpCompany {
  id: string;
  name: string;
  size: string;
  /** What the rules make of its country. A test of the server holds the two together. */
  follows: FollowsCountry;
  /** Its places and teams, each after the one it stands under. The first place and the last team are those of the first person. */
  parts: [PartToAdd, ...PartToAdd[]];
  /** The first one sets the company up. */
  people: [MadeUpPerson, ...MadeUpPerson[]];
}

const person = (number: number, name: string): MadeUpPerson => ({ id: `20000000-0000-4000-8000-00000000000${number}`, name: `${name} Example`, address: `${name.toLowerCase()}@example.com` });

const key = (number: number) => `40000000-0000-4000-8000-00000000000${number}`;
const place = (number: number, name: string, country: string, zone: string): PartToAdd => ({ part: 'place', id: key(number), name, follows: { country, zone } });
const team = (number: number, name: string, above?: number): PartToAdd => ({ part: 'team', id: key(number), name, above: above === undefined ? null : key(above) });

/** In the order of their names. The keys are always the same, so that they are put in once, whoever does it. Eli works for both companies, with one address. */
export const madeUp: readonly MadeUpCompany[] = [
  { id: '10000000-0000-4000-8000-000000000001', name: 'Paper Lantern Bakery', size: '11-50', follows: { country: 'GB', currency: 'GBP', dates: 'dd/MM/yyyy', numbers: '1,234,567.89', zone: 'Europe/London' },
    parts: [place(1, 'Old mill', 'GB', 'Europe/London'), place(2, 'Harbour shop', 'GB', 'Europe/London'), team(3, 'Baking'), team(4, 'Shop'), team(5, 'Night baking', 3)],
    people: [person(1, 'Amina'), person(2, 'Bo'), person(5, 'Eli')] },
  { id: '10000000-0000-4000-8000-000000000002', name: 'Seven Kites Travel', size: '1-10', follows: { country: 'NL', currency: 'EUR', dates: 'dd-MM-yyyy', numbers: '1.234.567,89', zone: 'Europe/Amsterdam' },
    parts: [place(1, 'Canal office', 'NL', 'Europe/Amsterdam'), place(2, 'Lisbon desk', 'PT', 'Europe/Lisbon'), team(3, 'Travel advice'), team(4, 'Groups', 3)],
    people: [person(3, 'Chen'), person(4, 'Dita'), person(6, 'Eli')] },
];

/**
 * Makes each of them as the app makes every company: an invitation, its answers, and the company whole. One that is there keeps what it has, and gets what it has not.
 * Two things differ. Their keys are always the same, and their log begins empty: what somebody tries there begins with line 1.
 * `as`: does the work in one transaction, as the role that owns the tables. `keyOf`: where one of this name stands under another key, as in older records of `npm start`.
 */
export async function makeMadeUp(as: (work: (ask: Ask) => Promise<void>) => Promise<void>, keyOf: (name: string) => Promise<string | undefined> = async () => undefined): Promise<void> {
  for (const { id: usual, name, size, follows, parts, people } of madeUp) {
    const company = await keyOf(name) ?? usual;
    const [first] = people;
    await as(async (ask) => {
      const inside = (address: string, more: { account?: string; invitation?: Buffer } = {}) => nameNow(ask, { address, ...more });
      // The rule of the tables binds their owner too. So each company is written as that company.
      await ask("select set_config('madav.company', $1, true)", [company]);
      if (!(await ask('select from company where id = $1', [company])).length) {
        const invitation = randomBytes(32);
        await inside(first.address, { invitation });
        await putInvitation(ask, invitation, first.address, company);
        await ask('insert into account (address) values ($1) on conflict do nothing', [first.address]);
        const [is] = await ask<{ id: string }>('select id from account where address = $1', [first.address]);
        await ask(`update company_invitation set account = $2, name = $3, country = $4, size = $5 where mark = $1 and ${HOLDS}`, [invitation, is?.id, name, follows.country, size]);
        await inside(first.address, { account: is?.id, invitation });
        await makeCompany(ask, company, first.address, { ...follows, name, size, person: first.name }, first.id);
        await useUp(ask, invitation);
      }
      for (const person of people) {
        await inside(person.address);
        await letIn(ask, company, person, person.address);
      }
      await addSettings(ask, company, first.id, { name, size, ...follows });
      // Once, so that what somebody has changed here stays changed.
      if (!(await ask('select from place union all select from team limit 1')).length) {
        for (const part of parts) await putPart(ask, company, part);
        const [main] = await ask<{ id: string }>('select id from legal_company where main');
        const [is] = await ask('select from entry where person = $1 and ended is null', [first.id]);
        if (main && is) await putBelonging(ask, company, first.id, main.id, parts[0].id, parts.at(-1)?.id ?? null);
      }
      // Everybody here has their name already.
      await nextDone(ask, company, 'your-name');
    });
  }
}
