// The made-up companies and people, for `npm start` and for the trial version. Nobody here is real.
export interface MadeUpPerson {
  id: string;
  name: string;
  /** Where they get emails. They sign in with it. */
  address: string;
}
export interface MadeUpCompany { id: string; name: string; people: MadeUpPerson[] }

const person = (number: number, name: string): MadeUpPerson => ({ id: `20000000-0000-4000-8000-00000000000${number}`, name: `${name} Example`, address: `${name.toLowerCase()}@example.com` });

/** In the order of their names. The keys are always the same, so that they are put in once, whoever does it. Eli works for both companies, with one address. */
export const madeUp: readonly MadeUpCompany[] = [
  { id: '10000000-0000-4000-8000-000000000001', name: 'Paper Lantern Bakery', people: [person(1, 'Amina'), person(2, 'Bo'), person(5, 'Eli')] },
  { id: '10000000-0000-4000-8000-000000000002', name: 'Seven Kites Travel', people: [person(3, 'Chen'), person(4, 'Dita'), person(6, 'Eli')] },
];

/** Where the owner of a made-up company gets emails: its first person. Undefined: there is no such company. */
export const madeUpOwner = (company: string | undefined): string | undefined => madeUp.find(({ name }) => name === company)?.people[0]?.address;

/** Until there are rights, the first person of each made-up company is the one who may see its log. */
export const isMadeUpOwner = (person: string): boolean => madeUp.some(({ people }) => people[0]?.id === person);
