// What is answered about the places, teams and legal companies of a company, and about who belongs where: docs/reference/places-and-teams.md.
import type { BelongingAnswer, BelongingPerson, CompanyPart, NewPart, PartAnswer, PartDone, PartsAnswer, PartsOfCompany } from '@madav-hr-management-v1/shared';
import { followsFrom } from './countries.ts';

type Report = (fault: unknown) => void;

/** What the rules need from the records of the company the person belongs to. */
export interface PartsOfOne {
  readParts(): Promise<PartsOfCompany>;
  readBelonging(): Promise<BelongingPerson[]>;
}

/** Undefined: nothing is there, as for whoever may not see them. */
export async function answerParts(own: PartsOfOne | undefined, report: Report): Promise<PartsAnswer | undefined> {
  try { return own && { state: 'parts', ...await own.readParts() }; } catch (fault) { report(fault); return { state: 'away' }; }
}
export async function answerBelonging(own: PartsOfOne | undefined, report: Report): Promise<BelongingAnswer | undefined> {
  try { return own && { state: 'belonging', people: await own.readBelonging() }; } catch (fault) { report(fault); return { state: 'away' }; }
}

type Follows = NonNullable<ReturnType<typeof followsFrom>>;
/** A new one, with what follows from its country. Undefined: there is no such country, or it has several time zones and none of them was chosen. */
export function partToAdd(part: CompanyPart, { country, zone, above, ...sent }: NewPart): { id: string; name: string; sure?: boolean } & ({ part: 'team'; above?: string | null } | { part: 'place'; follows: Follows } | { part: 'legal-company'; follows: Follows }) | undefined {
  if (part === 'team') return { ...sent, part, ...(above !== undefined && { above }) };
  const follows = country === undefined ? undefined : followsFrom(country, zone);
  return follows && { ...sent, part, follows };
}

/** Does something and says what came of it. Undefined: there is nothing to change for this person. `maybe`: it can have been done all the same. */
export async function answerPart(work: () => Promise<PartDone | undefined>, report: Report, maybe: (fault: unknown) => boolean): Promise<PartAnswer | undefined> {
  try { return await work(); } catch (fault) { report(fault); return { state: maybe(fault) ? 'unknown' : 'not-done' }; }
}
