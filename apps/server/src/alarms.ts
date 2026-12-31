// The one place where a serious thing is raised: the app is down, a backup failed, information is at risk. Everything else is a fault.
import type { KeptAlarm, Records } from '@madav-hr-management-v1/records';
import { isAlarmKind, type AlarmKind } from '@madav-hr-management-v1/shared';
import type { Log } from './log.ts';

export interface Alarm { kind: AlarmKind; place: string; since: Date }

export interface Alarms {
  /** Raises it, once a case: while it goes on, it is not told again, by no copy of the app and not after a new start. It never fails. */
  raise(kind: AlarmKind, place: string): Promise<void>;
  /** The case is over. The next one is raised anew. */
  end(kind: AlarmKind, place: string): Promise<void>;
  /** Those this server raised itself and that go on. */
  own(): Alarm[];
  /** All that go on, the oldest first. */
  going(): Promise<Alarm[]>;
}

/** `tell` is the door for sending: it hears each case once. Nothing sends yet. It comes with step 75, which brings the emails. */
export function keepAlarms(records: Pick<Records, 'raiseAlarm' | 'endAlarm' | 'readAlarms'>, log: Log, tell: (alarm: Alarm) => void = () => undefined): Alarms {
  const mine = new Map<string, { alarm: Alarm; kept: boolean }>();
  /** Over, and the records do not know it yet. */
  const over = new Map<string, { kind: AlarmKind; place: string }>();
  const keyOf = ({ kind, place }: Pick<KeptAlarm, 'kind' | 'place'>) => `${kind} ${place}`;

  // One after the other, so that the end of a case never overtakes its beginning.
  let before: Promise<unknown> = Promise.resolve();
  const inTurn = (work: () => Promise<void>): Promise<void> => {
    const now = before.then(work);
    before = now.catch(() => undefined);
    return now;
  };

  /** Writes what the records did not take before. Fails at the first thing they still do not take. */
  const catchUp = async () => {
    for (const [key, { kind, place }] of over) { await records.endAlarm(kind, place); over.delete(key); }
    for (const one of mine.values()) if (!one.kept) { await records.raiseAlarm(one.alarm); one.kept = true; }
  };

  return {
    raise: (kind, place) => inTurn(async () => {
      const alarm = { kind, place, since: new Date() };
      if (mine.has(keyOf(alarm))) return;
      const one = { alarm, kept: false };
      let fresh = true;   // while the records are away, this server alone knows of it
      try {
        await catchUp();
        fresh = await records.raiseAlarm(alarm);
        one.kept = true;
      } catch { /* it is written once they are back */ }
      mine.set(keyOf(alarm), one);
      if (!fresh) return;
      log.error(`Alarm: ${kind}, at ${place}`);
      try { tell(alarm); } catch { log.error('An alarm could not be told'); }
    }),
    end: (kind, place) => inTurn(async () => {
      const key = keyOf({ kind, place });
      if (mine.delete(key)) log.info(`The alarm is over: ${kind}, at ${place}`);
      over.set(key, { kind, place });
      await catchUp().catch(() => undefined);
    }),
    own: () => [...mine.values()].map(({ alarm }) => alarm),
    async going() {
      const all = new Map<string, Alarm>();
      for (const one of await records.readAlarms().catch(() => [])) if (isAlarmKind(one.kind) && !over.has(keyOf(one))) all.set(keyOf(one), { ...one, kind: one.kind });
      for (const { alarm } of mine.values()) if (!all.has(keyOf(alarm))) all.set(keyOf(alarm), alarm);
      return [...all.values()].sort((a, b) => a.since.getTime() - b.since.getTime());
    },
  };
}
