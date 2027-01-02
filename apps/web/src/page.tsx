import { wording, type GreetingAnswer } from '@madav-hr-management-v1/shared';
import { Loading, Page, WentWrong } from '@madav-hr-management-v1/ui';
import { useEffect, useState } from 'react';
import { askGreeting, askUntilGreeted } from './ask.ts';
import { numberOf } from './faults.ts';
import { Next } from './next.tsx';

/** Home: so far the greeting from the records, and for the first person of a company what comes next. */
export function Home({ first }: { first: boolean }) {
  const [answer, setAnswer] = useState<GreetingAnswer>();
  const [number, setNumber] = useState<string>();
  useEffect(() => askUntilGreeted(setAnswer, () => askGreeting((fault) => setNumber(numberOf(fault, 'home')))), []);
  return <View answer={answer} number={number} first={first} />;
}

/** Its three forms: still loading, the greeting, and "cannot be reached" with the number of the fault. */
export function View({ answer, number, first }: { answer: GreetingAnswer | undefined; number?: string; first?: boolean }) {
  if (answer === undefined) return <Page live><Loading>{wording.loading}</Loading></Page>;
  if (answer.state === 'greeting') return <Page live title={answer.greeting}>{first && <Next />}</Page>;
  return <Page live title={wording.away.title}><WentWrong trying more={number && wording.fault.number(number)}>{wording.away.line}</WentWrong></Page>;
}
