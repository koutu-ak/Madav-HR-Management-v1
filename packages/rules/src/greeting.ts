import type { GreetingAnswer } from '@madav-hr-management-v1/shared';

/** What the rules need from the records. Whoever puts the parts together hands it in. */
export interface GreetingRecords {
  readGreeting(): Promise<string | undefined>;
}

/**
 * Decides what is answered when somebody opens the page.
 * It never fails: a fault goes to `report`, and the person is told that the records are away.
 */
export async function answerGreeting(records: GreetingRecords, report: (fault: unknown) => void): Promise<GreetingAnswer> {
  try {
    const greeting = await records.readGreeting();
    if (greeting !== undefined) return { state: 'greeting', greeting };
    report(new Error('The records hold no greeting.'));
  } catch (fault) {
    report(fault);
  }
  return { state: 'away' };
}
