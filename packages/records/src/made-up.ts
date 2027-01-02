// The made-up companies and people, for `npm start` and for the trial version. Nobody here is real.
export interface MadeUpPerson { id: string; name: string }
export interface MadeUpCompany { id: string; name: string; people: MadeUpPerson[] }

const person = (number: number, name: string): MadeUpPerson => ({ id: `20000000-0000-4000-8000-00000000000${number}`, name: `${name} Example` });

/** In the order of their names. The keys are always the same, so that they are put in once, whoever does it. */
export const madeUp: readonly MadeUpCompany[] = [
  { id: '10000000-0000-4000-8000-000000000001', name: 'Paper Lantern Bakery', people: [person(1, 'Amina'), person(2, 'Bo')] },
  { id: '10000000-0000-4000-8000-000000000002', name: 'Seven Kites Travel', people: [person(3, 'Chen'), person(4, 'Dita')] },
];

/** Where the owner of a made-up company gets emails: its first person, by their first name. Undefined: there is no such company. */
export function madeUpOwner(company: string | undefined): string | undefined {
  const owner = madeUp.find(({ name }) => name === company)?.people[0];
  return owner && `${owner.name.split(' ')[0]?.toLowerCase()}@example.com`;
}
