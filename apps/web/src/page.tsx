import { wording, type GreetingAnswer } from '@madav-hr-management-v1/shared';
import { Loading, Page, WentWrong } from '@madav-hr-management-v1/ui';
import { useEffect, useState } from 'react';
import { askUntilGreeted } from './ask.ts';

/** Home: so far the greeting from the records. */
export function Home() {
  const [answer, setAnswer] = useState<GreetingAnswer>();
  useEffect(() => askUntilGreeted(setAnswer), []);
  return <View answer={answer} />;
}

/** Its three forms: still loading, the greeting, and "cannot be reached". */
export function View({ answer }: { answer: GreetingAnswer | undefined }) {
  if (answer === undefined) return <Page live><Loading>{wording.loading}</Loading></Page>;
  if (answer.state === 'greeting') return <Page live title={answer.greeting} />;
  return <Page live title={wording.away.title}><WentWrong trying>{wording.away.line}</WentWrong></Page>;
}
