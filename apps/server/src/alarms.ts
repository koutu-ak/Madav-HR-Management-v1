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

/** What this server remembers of an alarm. It holds alone while the records are away. As long as they answer, they decide. */
interface Remembered {
  alarm: Alarm;
  /** The records have it. */
  kept: boolean;
  /** Raised anew while the records were away. Another copy may have ended the case before, and this is the next one. */
  again?: Alarm;
}

/**
 * `tell` is the door for sending: it hears each case once. What fails in it, at once or later, stops nothing here.
 * Nothing sends yet. It comes with step 75, which brings the emails.
 */
export function keepAlarms(records: Pick<Records, 'raiseAlarm' | 'endAlarm' | 'readAlarms'>, log: Log, tell: (alarm: Alarm) => void | Promise<void> = () => undefined): Alarms {
  const mine = new Map<string, Remembered>();
  /** Over, and the records do not know it yet. */
  const over = new Map<string, { kind: AlarmKind; place: string }>();
  const keyOf = ({ kind, place }: Pick<KeptAlarm, 'kind' | 'place'>) => `${kind} ${place}`;

  // One after the other, so that the end of a case never overtakes its beginning.
  let before: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const now = before.then(work);
    before = now.catch(() => undefined);
    return now;
  };

  const say = (alarm: Alarm) => {
    log.error(`Alarm: ${alarm.kind}, at ${alarm.place}`);
    new Promise<void>((done) => { done(tell(alarm)); }).catch(() => { log.error('An alarm could not be told'); });
  };

  /** Writes what the records did not take before. Fails at the first thing they still do not take. */
  const catchUp = async () => {
    for (const [key, { kind, place }] of over) { await records.endAlarm(kind, place); over.delete(key); }
    for (const one of mine.values()) {
      if (!one.kept) { await records.raiseAlarm(one.alarm); one.kept = true; }
      if (one.again) {
        const { again } = one;
        if (await records.raiseAlarm(again)) { one.alarm = again; say(again); }
        one.again = undefined;
      }
    }
  };

  return {
    raise: (kind, place) => inTurn(async () => {
      const alarm = { kind, place, since: new Date() };
      const key = keyOf(alarm);
      try {
        await catchUp();
        const fresh = await records.raiseAlarm(alarm);
        if (fresh || !mine.has(key)) mine.set(key, { alarm, kept: true });
        if (fresh) say(alarm);
      } catch {
        // The records are away, and this server alone knows of it. It is written once they are back.
        const known = mine.get(key);
        if (known?.kept) known.again ??= alarm;
        if (known) return;
        mine.set(key, { alarm, kept: false });
        say(alarm);
      }
    }),
    end: (kind, place) => inTurn(async () => {
      const key = keyOf({ kind, place });
      if (mine.delete(key)) log.info(`The alarm is over: ${kind}, at ${place}`);
      over.set(key, { kind, place });
      await catchUp().catch(() => undefined);
    }),
    own: () => [...mine.values()].map(({ alarm }) => alarm),
    going: () => inTurn(async () => {
      const found = await records.readAlarms().catch(() => undefined);
      const all = new Map<string, Alarm>();
      for (const one of found ?? []) if (isAlarmKind(one.kind) && !over.has(keyOf(one))) all.set(keyOf(one), { ...one, kind: one.kind });
      for (const [key, { alarm, kept, again }] of mine) {
        if (all.has(key)) continue;
        // The records had it and have it no more: another copy has ended the case.
        if (found && kept && !again) mine.delete(key);
        else all.set(key, alarm);
      }
      return [...all.values()].sort((a, b) => a.since.getTime() - b.since.getTime());
    }),
  };
}
