import type { CompanyRecords } from '@madav-hr-management-v1/records';
import type { Alarms } from './alarms.ts';
import type { Faults } from './faults.ts';
import type { Log } from './log.ts';

export interface LogKeeping {
  /** Somebody of this company uses the app: its log is looked after from now on. */
  saw(company: string): void;
  /** What the last check has found wrong. */
  brokenOf(company: string): number | 'keep' | undefined;
  stop(): void;
}

export interface Rounds {
  /** How long after somebody was first seen, in milliseconds: the app has other things to do at that moment. */
  first: number;
  every: number;
  /** After one that did not go well. */
  again: number;
}
const ROUNDS: Rounds = { first: 10_000, every: 86_400_000, again: 600_000 };

/**
 * Looks after the log of each company once a day: lines that are older than the company keeps them go, and every mark is checked.
 * The role of the app cannot list the companies, so it knows those somebody has used since the start. Step 76 brings work that runs by itself, and takes this over.
 */
export function keepLogs(
  of: (company: string) => Pick<CompanyRecords, 'removeOldLines' | 'checkLog'>,
  { faults, alarms, log }: { faults: Pick<Faults, 'report'>; alarms: Pick<Alarms, 'raise' | 'end'>; log: Log },
  { first, every, again }: Rounds = ROUNDS,
): LogKeeping {
  const known = new Set<string>();
  const broken = new Map<string, number | 'keep'>();
  const waiting = new Set<ReturnType<typeof setTimeout>>();
  let stopped = false;
  // One company after the other, so that this never takes more than one connection from the people.
  let before: Promise<void> = Promise.resolve();

  const round = async (company: string) => {
    if (stopped) return;
    try {
      const records = of(company);
      const went = await records.removeOldLines();
      // Neither a company nor a person is named in the server's log.
      if (went) log.info(`Old lines went from the log of a company, by its own rule: ${went}`);
      const checked = await records.checkLog();
      if (checked.broken !== undefined) {
        broken.set(company, checked.broken);
        log.error(`The log of a company is not whole: ${checked.broken === 'keep' ? 'how long it is kept' : `line ${checked.broken}`}. Its own page says so too`);
        await alarms.raise('information-at-risk', 'log');
      } else if (broken.delete(company) && !broken.size) await alarms.end('information-at-risk', 'log');
      later(company, every);
    } catch (fault) {
      if (stopped) return;
      faults.report(fault, 'log');
      later(company, again);
    }
  };
  const later = (company: string, pause: number) => {
    if (stopped) return;
    const timer = setTimeout(() => { waiting.delete(timer); before = before.then(() => round(company)); }, pause);
    timer.unref();
    waiting.add(timer);
  };

  return {
    saw(company) {
      if (known.has(company)) return;
      known.add(company);
      later(company, first);
    },
    brokenOf: (company) => broken.get(company),
    stop() {
      stopped = true;
      for (const timer of waiting) clearTimeout(timer);
    },
  };
}
