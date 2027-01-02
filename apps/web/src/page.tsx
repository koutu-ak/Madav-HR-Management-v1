import { wording, type GreetingAnswer } from '@madav-hr-management-v1/shared';
import { Loading, Page, WentWrong } from '@madav-hr-management-v1/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { askGreeting, askUntilGreeted } from './ask.ts';
import { numberOf } from './faults.ts';
import { useNext } from './next.tsx';

/** Home: so far the greeting from the records, and for the first person of a company what comes next. */
export function Home() {
  const [answer, setAnswer] = useState<GreetingAnswer>();
  const [number, setNumber] = useState<string>();
  useEffect(() => askUntilGreeted(setAnswer, () => askGreeting((fault) => setNumber(numberOf(fault, 'home')))), []);
  const greeted = answer?.state === 'greeting';
  const { asked, list } = useNext(greeted);
  return <View answer={greeted && !asked ? undefined : answer} number={number} next={list} />;
}

/** Its three forms: still loading, the greeting, and "cannot be reached" with the number of the fault. */
export function View({ answer, number, next }: { answer: GreetingAnswer | undefined; number?: string; next?: ReactNode }) {
  if (answer === undefined) return <Page live><Loading>{wording.loading}</Loading></Page>;
  if (answer.state === 'greeting') return <Page live title={answer.greeting}>{next}</Page>;
  return <Page live title={wording.away.title}><WentWrong trying more={number && wording.fault.number(number)}>{wording.away.line}</WentWrong></Page>;
}
