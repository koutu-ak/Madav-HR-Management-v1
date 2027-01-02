// The settings of a company, its first person, and the list of what comes next. How a step adds to them: docs/reference/setting-up.md.
import type { Act, CompanySetting, LogPerson, NextThing, SameName, SettingsOfCompany } from '@madav-hr-management-v1/shared';
import type { Within } from './companies.ts';
import type { Ask } from './faults.ts';
import { actingIn } from './log.ts';
import { keepOldName, sameName } from './part-names.ts';
import type { FollowsCountry } from './set-up.ts';
import { naming } from './sign-in.ts';

/** What is changed: one setting, or the country with all that follows from it. */
export type SettingChange = { setting: Exclude<CompanySetting, 'country'>; value: string; /** Another legal company has this name, and it is meant. */ sure?: true } | { setting: 'country'; follows: FollowsCountry };
export interface KeptSettings { settings: SettingsOfCompany; first: string; /** Everybody with an entry that holds, by their names. */ people: LogPerson[] }

export interface SettingsRecords {
  /** Undefined: it has none, because it was made before there were any. */
  readSettings(): Promise<KeptSettings | undefined>;
  /** The act of the first person. False: whoever asks is not that any more, and nothing was done. Chosen again as it stands, there is no line in the log. `same-name`: another legal company is called so, and nobody has said that it is meant. */
  changeSetting(who: LogPerson, change: SettingChange): Promise<boolean | SameName>;
  /** Somebody says what they are called, and that is done on the list. False: they have no entry any more. */
  changeName(who: LogPerson, name: string): Promise<boolean>;
  /** The key of the first person, and where they get emails. */
  readFirst(): Promise<string | undefined>;
  firstAddress(): Promise<string | undefined>;
  /** Hands this over to somebody of the company with an entry that holds. False: there is no such person, or whoever asks is not the first one any more. */
  handOver(who: LogPerson, to: string): Promise<boolean>;
  /** The things of the list that do not stand on it any more. */
  readNext(): Promise<{ thing: string; how: 'done' | 'put-away' }[]>;
  /** Puts one away, or brings it back. */
  changeNext(thing: NextThing, away: boolean): Promise<void>;
}

// The names of the columns are ours, and no value of anybody stands in the text of a question.
const LEGAL = ['name', 'currency', 'dates', 'numbers', 'zone'] as const;

/** Whoever changes the first person, or ends an entry, holds this line until they are done. So neither reads what the other is about to change. */
export const lockFirst = async (ask: Ask): Promise<string | undefined> => (await ask<{ first: string }>('select first_person as first from company_setting for update'))[0]?.first;

export function settingsRecords(within: Within, company: string): SettingsRecords {
  const act = actingIn(within, company);
  const readFirst = () => within(company, async (ask) => (await ask<{ first: string }>('select first_person as first from company_setting'))[0]?.first);
  return {
    readFirst,
    async firstAddress() {
      const [is] = await within(company, (ask) => ask<{ account: string }>('select account from entry join company_setting on first_person = person'));
      return is && naming(within, { account: is.account })(company, async (ask) => (await ask<{ address: string }>('select address from account where id = $1', [is.account]))[0]?.address);
    },
    readSettings: () => within(company, async (ask) => {
      const [is] = await ask<SettingsOfCompany & { first: string }>(`select l.name, l.country, l.currency, l.dates, l.numbers, l.zone, s.size, s.first_person as first
        from company c join legal_company l on l.company = c.id and l.main join company_setting s on s.company = c.id`);
      if (!is) return undefined;
      const { first, ...settings } = is;
      return { settings, first, people: await ask<LogPerson>('select person as id, name from entry where ended is null order by name, person') };
    }),
    changeSetting: (who, change) => act(({ line }: { is: boolean | SameName; line?: Act }) => line, async (ask) => {
      if (await lockFirst(ask) !== who.id) return { is: false };
      let changed: unknown[];
      let renamed: string | undefined;
      if (change.setting === 'country') {
        const { country, currency, dates, numbers, zone } = change.follows;
        changed = await ask('update legal_company set country = $1, currency = $2, dates = $3, numbers = $4, zone = $5 where main and (country, currency, dates, numbers, zone) is distinct from ($1, $2, $3, $4, $5) returning id', [country, currency, dates, numbers, zone]);
      } else if (change.setting === 'size') changed = await ask('update company_setting set size = $1 where size <> $1 returning company', [change.value]);
      else {
        const column = LEGAL.find((one) => one === change.setting);
        // What the company was called until now is never lost.
        const [main] = change.setting === 'name' ? await ask<{ id: string }>('select id from legal_company where main and name <> $1', [change.value]) : [];
        const same = main && !change.sure ? await sameName(ask, 'legal-company', change.value, main.id) : undefined;
        if (same) return { is: same };
        if (main) await keepOldName(ask, company, 'legal-company', main.id);
        renamed = main?.id;
        changed = await ask(`update legal_company set ${column} = $1 where main and ${column} <> $1 returning id`, [change.value]);
      }
      // Another name is the same act as on the page of the legal companies, and has the same line.
      const line: Act = renamed === undefined ? { kind: 'company-changed', who, fields: { setting: change.setting } } : { kind: 'part-renamed', who, fields: { part: 'legal-company', key: renamed } };
      return { is: true, ...(changed.length && { line }) };
    }).then(({ is }) => is),
    changeName: (who, name) => act(({ line }: { is: boolean; line?: Act }) => line, async (ask) => {
      const [was] = await ask<{ name: string }>('select name from entry where person = $1 and ended is null for update', [who.id]);
      if (!was) return { is: false };
      await nextDone(ask, company, 'your-name');
      if (was.name === name) return { is: true };
      await ask('update entry set name = $2 where person = $1', [who.id, name]);
      return { is: true, line: { kind: 'name-changed', who: { ...who, name } } };
    }).then(({ is }) => is),
    handOver: (who, to) => act((found: LogPerson | undefined) => found && { kind: 'first-person-changed', who, forWhom: found }, async (ask) => {
      if (await lockFirst(ask) !== who.id || to === who.id) return undefined;
      const [next] = await ask<LogPerson>('select person as id, name from entry where person = $1 and ended is null', [to]);
      if (next) await ask('update company_setting set first_person = $1', [next.id]);
      return next;
    }).then((found) => found !== undefined),
    readNext: () => within(company, (ask) => ask<{ thing: string; how: 'done' | 'put-away' }>('select thing, how from next_thing order by thing')),
    changeNext: (thing, away) => within(company, async (ask) => {
      if (away) await ask("insert into next_thing (company, thing, how) values ($1, $2, 'put-away') on conflict (company, thing) do nothing", [company, thing]);
      else await ask('delete from next_thing where thing = $1', [thing]);
    }),
  };
}

/** One of the list is done. It is a part of the act that does it, like `putEmail`, so both are kept or neither. */
export async function nextDone(ask: Ask, company: string, thing: NextThing): Promise<void> {
  await ask("insert into next_thing (company, thing, how) values ($1, $2, 'done') on conflict (company, thing) do update set how = 'done', since = now() where next_thing.how <> 'done'", [company, thing]);
}
