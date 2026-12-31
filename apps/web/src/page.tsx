import { wording, type GreetingAnswer } from '@madav-hr-management-v1/shared';
import { Loading, Page, WentWrong } from '@madav-hr-management-v1/ui';
import { useEffect, useState } from 'react';
import { askGreeting, askUntilGreeted } from './ask.ts';
import { numberOf } from './faults.ts';

/** Home: so far the greeting from the records. */
export function Home() {
  const [answer, setAnswer] = useState<GreetingAnswer>();
  const [number, setNumber] = useState<string>();
  useEffect(() => askUntilGreeted(setAnswer, () => askGreeting((fault) => setNumber(numberOf(fault, 'home')))), []);
  return <View answer={answer} number={number} />;
}

/** Its three forms: still loading, the greeting, and "cannot be reached" with the number of the fault. */
export function View({ answer, number }: { answer: GreetingAnswer | undefined; number?: string }) {
  if (answer === undefined) return <Page live><Loading>{wording.loading}</Loading></Page>;
  if (answer.state === 'greeting') return <Page live title={answer.greeting} />;
  return <Page live title={wording.away.title}><WentWrong trying more={number && wording.fault.number(number)}>{wording.away.line}</WentWrong></Page>;
}
