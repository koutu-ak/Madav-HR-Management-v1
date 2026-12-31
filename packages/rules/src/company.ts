import type { CompanyAnswer } from '@madav-hr-management-v1/shared';

/** What the rules need from the records of the company the person belongs to. They hold nothing of any other. */
export interface OneCompany {
  readCompany(id: string): Promise<{ name: string } | undefined>;
}

/**
 * Decides what is answered at the address of a company. `own` is not there while nobody knows for which company somebody asks.
 * Undefined means: nothing is there. It is the same for another company and for one that never was, so nobody learns which.
 */
export async function answerCompany(own: OneCompany | undefined, id: string, report: (fault: unknown) => void): Promise<CompanyAnswer | undefined> {
  if (!own) return undefined;
  try {
    const company = await own.readCompany(id);
    return company && { state: 'company', name: company.name };
  } catch (fault) {
    report(fault);
    return { state: 'away' };
  }
}
