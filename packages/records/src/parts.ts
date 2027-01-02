// Places, teams and legal companies, and to which of them each person belongs. How a later step asks for them, points to one and says that it uses one: docs/reference/places-and-teams.md.
import {
  plainName, TEAM_LEVELS, type Act, type BelongingPerson, type BelongingSent, type CompanyPart, type LogPerson, type PartChange, type PartDone, type PartsOfCompany,
} from '@madav-hr-management-v1/shared';
import type { Within } from './companies.ts';
import type { Ask } from './faults.ts';
import { actingIn } from './log.ts';
import { keepOldName, nameThen, TABLE } from './part-names.ts';
import type { FollowsCountry } from './set-up.ts';
import { lockFirst, nextDone } from './settings.ts';

/** What is added. What follows from its country the rules know. */
export type PartToAdd = { id: string; name: string; sure?: boolean } & ({ part: 'team'; above?: string | null } | { part: 'place'; follows: Pick<FollowsCountry, 'country' | 'zone'> } | { part: 'legal-company'; follows: FollowsCountry });

/** Of each act: undefined says that whoever asks is not the first person any more, or that something it names is not there. Nothing was done then. */
export interface PartRecords {
  readParts(): Promise<PartsOfCompany>;
  /** Everybody with an entry that holds. */
  readBelonging(): Promise<BelongingPerson[]>;
  addPart(who: LogPerson, part: PartToAdd): Promise<PartDone | undefined>;
  changePart(who: LogPerson, part: CompanyPart, id: string, change: PartChange): Promise<PartDone | undefined>;
  /** Gives somebody another legal company, place or team. */
  changeBelonging(who: LogPerson, person: string, to: BelongingSent): Promise<PartDone | undefined>;
  /** The time zone of a place, also of one that is closed. */
  zoneOf(place: string): Promise<string | undefined>;
  /** What something was called at this moment, by the clock. */
  nameAt(part: CompanyPart, id: string, when: Date): Promise<string | undefined>;
}

interface Kept { id: string; name: string; open: boolean }
/** What an act has come to, and its lines in the log. */
interface Came { is?: PartDone; lines?: Act[] }
const done = (lines: Act[]): Came => ({ is: { state: 'changed' }, lines });
const not = (is?: PartDone): Came => ({ is });

/** Whoever has an entry that holds, and where they belong. Without a line they belong to the main legal company. */
const HERE = `select e.person as id, e.name, coalesce(b.legal_company, (select id from legal_company where main)) as legal_company, b.place, b.team
  from entry e left join belonging b on b.person = e.person where e.ended is null`;

const find = async (ask: Ask, part: CompanyPart, id: string): Promise<Kept | undefined> => (await ask<Kept>(`select id, name, closed is null as open from ${TABLE[part]} where id = $1`, [id]))[0];

/** Another one that is called so, an open one first. */
async function sameName(ask: Ask, part: CompanyPart, name: string, but: string): Promise<PartDone | undefined> {
  const wanted = plainName(name);
  const all = (await ask<Kept>(`select id, name, closed is null as open from ${TABLE[part]} where id <> $1`, [but])).filter((one) => plainName(one.name) === wanted);
  const found = all.find(({ open }) => open) ?? all[0];
  return found && { state: 'same-name', name: found.name, open: found.open };
}

/** Puts one in. It is a part of an act. One of this key that is there already stays as it is: the same press came twice. */
export async function putPart(ask: Ask, company: string, part: PartToAdd): Promise<boolean> {
  const { id, name } = part;
  let made: unknown[];
  if (part.part === 'team') made = await ask('insert into team (company, id, name, above, above_level) select $1, $2, $3, $4, (select level from team where id = $4) on conflict (company, id) do nothing returning id', [company, id, name, part.above ?? null]);
  else if (part.part === 'place') made = await ask('insert into place (company, id, name, country, zone) values ($1, $2, $3, $4, $5) on conflict (company, id) do nothing returning id', [company, id, name, part.follows.country, part.follows.zone]);
  else {
    const { country, currency, dates, numbers, zone } = part.follows;
    made = await ask('insert into legal_company (company, id, main, name, country, currency, dates, numbers, zone) values ($1, $2, false, $3, $4, $5, $6, $7, $8) on conflict (company, id) do nothing returning id', [company, id, name, country, currency, dates, numbers, zone]);
  }
  if (made.length && part.part !== 'legal-company') await nextDone(ask, company, part.part === 'place' ? 'places' : 'teams');
  return made.length > 0;
}

/** Writes down where somebody belongs. It is a part of an act. */
export async function putBelonging(ask: Ask, company: string, person: string, legalCompany: string, place: string | null, team: string | null): Promise<void> {
  await ask(`insert into belonging (company, person, legal_company, place, team) values ($1, $2, $3, $4, $5)
    on conflict on constraint once_a_person do update set legal_company = excluded.legal_company, place = excluded.place, team = excluded.team`, [company, person, legalCompany, place, team]);
}

/** Everybody gets a line that names their legal company, the main one where nothing was said. So nobody goes over to another one unseen when the main one changes. */
const writeDownLegalCompanies = (ask: Ask, company: string) => ask(`insert into belonging (company, person, legal_company) select $1, e.person, l.id from entry e, legal_company l where l.main and e.ended is null
  on conflict on constraint once_a_person do update set legal_company = excluded.legal_company where belonging.legal_company is null`, [company]);

export function partRecords(within: Within, company: string): PartRecords {
  const act = actingIn(within, company);
  /**
   * One act of the first person. They come one after the other, in whichever copy of the app: each waits until the one before is kept, and sees what it has done.
   * So two never close a circle together, nor the last two legal companies, and nobody is put where somebody is just closing. For teams and places the keys in PostgreSQL hold the same, whoever asks.
   */
  const asFirst = (who: LogPerson, work: (ask: Ask) => Promise<Came>) => act(({ lines }: Came) => lines, async (ask) => (await lockFirst(ask) === who.id ? work(ask) : not())).then(({ is }) => is);

  /** Whether something can be chosen: it is there, and open. Undefined: it can. */
  const whyNot = async (ask: Ask, part: CompanyPart, id: string | null | undefined): Promise<Came | undefined> => {
    if (id === null || id === undefined) return undefined;
    const is = await find(ask, part, id);
    return is?.open ? undefined : not(is && { state: 'closed' });
  };
  /** Puts teams under another one, or under none. */
  const putUnder = async (ask: Ask, teams: string[], above: string | null): Promise<Came | undefined> => {
    if (above !== null) {
      const over = await ask<{ id: string; level: number }>('with recursive over as (select id, above, level from team where id = $1 union select t.id, t.above, t.level from team t join over on t.id = over.above) select id, level from over', [above]);
      if (over.some(({ id }) => teams.includes(id))) return not({ state: 'circle' });
      const [deepest] = await ask<{ levels: number }>('with recursive under as (select id, 1 as levels from team where id = any ($1::uuid[]) union all select t.id, under.levels + 1 from team t join under on t.above = under.id) select max(levels)::int as levels from under', [teams]);
      if ((over.find(({ id }) => id === above)?.level ?? 0) + (deepest?.levels ?? 1) > TEAM_LEVELS) return not({ state: 'too-deep' });
    }
    await ask('update team set above = $2, above_level = (select level from team where id = $2) where id = any ($1::uuid[])', [teams, above]);
    return undefined;
  };

  const close = async (ask: Ask, who: LogPerson, part: CompanyPart, id: string, to: { people?: string | null; teams?: string | null }): Promise<Came> => {
    const main = part === 'legal-company' && (await ask('select from legal_company where id = $1 and main', [id])).length > 0;
    if (part === 'legal-company' && !(await ask('select from legal_company where closed is null and id <> $1 limit 1', [id])).length) return not({ state: 'last' });
    const people = await ask<LogPerson>(`select id, name from (${HERE}) here where ${TABLE[part]} = $1 order by name, id`, [id]);
    const under = part === 'team' ? (await ask<{ id: string }>('select id from team where above = $1 and closed is null', [id])).map((one) => one.id) : [];
    // Nothing is taken for granted: where somebody or something has to go, the person has said it.
    if ((people.length || main) && to.people === undefined) return not({ state: 'asks', people: people.length, teams: under.length });
    if (under.length && to.teams === undefined) return not({ state: 'asks', people: people.length, teams: under.length });
    for (const [which, one] of [[part, to.people], ['team', to.teams]] as const) {
      if (one === id) return not({ state: 'closed' });
      const why = await whyNot(ask, which, one);
      if (why) return why;
    }
    const lines: Act[] = [];
    if (part === 'legal-company') await writeDownLegalCompanies(ask, company);
    if (under.length) {
      const why = await putUnder(ask, under, to.teams ?? null);
      if (why) return why;
      for (const _ of under) lines.push({ kind: 'team-moved', who });
    }
    if (people.length) {
      await ask(`update belonging set ${TABLE[part]} = $2 where person = any ($1::uuid[])`, [people.map((one) => one.id), to.people ?? null]);
      for (const person of people) lines.push({ kind: 'belonging-changed', who, forWhom: person, fields: { part } });
    }
    // Whoever has left keeps what they had, and it can be closed all the same.
    await ask('update belonging set here = null where here and person in (select person from entry where ended is not null)');
    if (main) {
      await ask('update legal_company set main = false where main');
      await ask('update legal_company set main = true where id = $1', [to.people]);
      lines.push({ kind: 'company-changed', who, fields: { setting: 'name' } });
    }
    await ask(`update ${TABLE[part]} set closed = now() where id = $1`, [id]);
    return done([...lines, { kind: 'part-closed', who, fields: { part } }]);
  };

  return {
    readParts: () => within(company, async (ask) => {
      const [all] = await ask<PartsOfCompany>(`with here as (${HERE}), lists as (select
          (select json_agg(json_build_object('id', id, 'name', name, 'open', open, 'country', country, 'zone', zone, 'people', coalesce(n, 0)) order by lower(name), name, id) from place left join (select place, count(*)::int as n from here group by place) h on h.place = id) as places,
          (select json_agg(json_strip_nulls(json_build_object('id', id, 'name', name, 'open', open, 'above', above, 'people', coalesce(n, 0))) order by lower(name), name, id) from team left join (select team, count(*)::int as n from here group by team) h on h.team = id) as teams,
          (select json_agg(json_build_object('id', id, 'name', name, 'open', closed is null, 'country', country, 'zone', zone, 'main', main, 'people', coalesce(n, 0)) order by main desc, lower(name), name, id) from legal_company left join (select legal_company, count(*)::int as n from here group by legal_company) h on h.legal_company = id) as legal)
        select coalesce(places, '[]') as places, coalesce(teams, '[]') as teams, coalesce(legal, '[]') as "legalCompanies" from lists`);
      return all ?? { places: [], teams: [], legalCompanies: [] };
    }),
    readBelonging: () => within(company, async (ask) => (await ask<{ is: BelongingPerson }>(`select json_strip_nulls(json_build_object('id', id, 'name', name, 'legalCompany', legal_company, 'place', place, 'team', team)) as is from (${HERE}) here order by lower(name), name, id`)).map(({ is }) => is)),

    addPart: (who, part) => asFirst(who, async (ask) => {
      // The same press for the second time: it is done already.
      if (await find(ask, part.part, part.id)) return done([]);
      const why = part.part === 'team' ? await whyNot(ask, 'team', part.above) : undefined;
      if (why) return why;
      if (part.part === 'team' && part.above != null && (await ask('select from team where id = $1 and level >= $2', [part.above, TEAM_LEVELS])).length) return not({ state: 'too-deep' });
      const same = part.sure ? undefined : await sameName(ask, part.part, part.name, part.id);
      if (same) return not(same);
      // From now on there are two. Everybody has the one there was, and it is written down so.
      if (part.part === 'legal-company') await writeDownLegalCompanies(ask, company);
      await putPart(ask, company, part);
      return done([{ kind: 'part-added', who, fields: { part: part.part } }]);
    }),

    changePart: (who, part, id, change) => asFirst(who, async (ask) => {
      const is = await find(ask, part, id);
      if (!is) return not();
      if ('name' in change) {
        if (is.name === change.name) return done([]);
        const same = change.sure ? undefined : await sameName(ask, part, change.name, id);
        if (same) return not(same);
        await keepOldName(ask, company, part, id);
        await ask(`update ${TABLE[part]} set name = $2 where id = $1`, [id, change.name]);
        return done([{ kind: 'part-renamed', who, fields: { part } }]);
      }
      if ('above' in change) {
        if (!is.open) return not({ state: 'closed' });
        const why = await whyNot(ask, 'team', change.above);
        if (why) return why;
        if ((await ask('select from team where id = $1 and above is not distinct from $2', [id, change.above])).length) return done([]);
        return await putUnder(ask, [id], change.above) ?? done([{ kind: 'team-moved', who }]);
      }
      if (change.open === is.open) return done([]);
      if (!change.open) return close(ask, who, part, id, change);
      // An open team stands under no closed one.
      if (part === 'team' && (await ask('select from team t join team a on a.id = t.above where t.id = $1 and a.closed is not null', [id])).length) return not({ state: 'closed' });
      const same = change.sure ? undefined : await sameName(ask, part, is.name, id);
      if (same) return not(same);
      await ask(`update ${TABLE[part]} set closed = null where id = $1`, [id]);
      return done([{ kind: 'part-opened', who, fields: { part } }]);
    }),

    changeBelonging: (who, person, to) => asFirst(who, async (ask) => {
      const [is] = await ask<{ id: string; name: string; legal_company: string; place: string | null; team: string | null }>(`select * from (${HERE}) here where id = $1`, [person]);
      if (!is) return not();
      const now = { 'legal-company': is.legal_company, place: is.place, team: is.team };
      const next = { 'legal-company': to.legalCompany ?? is.legal_company, place: to.place === undefined ? is.place : to.place, team: to.team === undefined ? is.team : to.team };
      const other = (['legal-company', 'place', 'team'] as const).filter((part) => now[part] !== next[part]);
      // Also what stays as it is has to be there: nothing is answered for what belongs to somebody else.
      for (const part of other) { const why = await whyNot(ask, part, next[part]); if (why) return why; }
      if (!other.length) return done([]);
      await putBelonging(ask, company, person, next['legal-company'], next.place, next.team);
      return done(other.map((part) => ({ kind: 'belonging-changed', who, forWhom: { id: is.id, name: is.name }, fields: { part } })));
    }),

    zoneOf: (place) => within(company, async (ask) => (await ask<{ zone: string }>('select zone from place where id = $1', [place]))[0]?.zone),
    nameAt: (part, id, when) => within(company, (ask) => nameThen(ask, part, id, when)),
  };
}
