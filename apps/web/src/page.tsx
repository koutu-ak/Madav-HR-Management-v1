import { wording, type GreetingAnswer } from '@madav-hr-management-v1/shared';
import { useEffect, useState } from 'react';
import { askUntilGreeted } from './ask.ts';

export function Page() {
  const [answer, setAnswer] = useState<GreetingAnswer>();
  useEffect(() => askUntilGreeted(setAnswer), []);
  return <View answer={answer} />;
}

/** The page's three forms: still loading, the greeting, and "cannot be reached". */
export function View({ answer }: { answer: GreetingAnswer | undefined }) {
  return (
    <main className="page" aria-live="polite">
      {answer === undefined && <p className="line">{wording.loading}</p>}
      {answer?.state === 'greeting' && <Title words={answer.greeting} />}
      {answer?.state === 'away' && (
        <>
          <Title words={wording.away.title} />
          <p className="line"><span className="dot" aria-hidden="true" />{wording.away.line}</p>
        </>
      )}
    </main>
  );
}

/** A title of the House theme: its last word stands in the accent. */
function Title({ words }: { words: string }) {
  const [, first = '', last = ''] = /^(.*?)(\S*)$/s.exec(words.trim()) ?? [];
  return <h1 className="title">{first}<em>{last}</em></h1>;
}
