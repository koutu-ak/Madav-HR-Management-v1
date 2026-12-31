import { COMPANIES_PATH, COMPANY_ADDRESS, isCompanyAnswer, wording, type CompanyAnswer } from '@madav-hr-management-v1/shared';
import { Loading, Page, WentWrong } from '@madav-hr-management-v1/ui';
import { useEffect, useState } from 'react';
import { askServer } from './ask.ts';
import { numberOf } from './faults.ts';
import { NotThere } from './not-there.tsx';

/** How long the page waits before it asks again while the records are away, in milliseconds. */
const PAUSE = 3000;

/** The key in the address of a company's page, or undefined where the address is another one. */
export const companyAt = (address: string): string | undefined => {
  const [, start, key, ...more] = address.split('/');
  return `/${start}` === COMPANY_ADDRESS && key && !more.length ? key : undefined;
};

type Seen = { answer?: CompanyAnswer; number?: string } | 'not there';

/** The page of a company. For who does not belong to it, it does not exist, and nothing says that it does for others. */
export function Company({ id }: { id: string }) {
  const [seen, setSeen] = useState<Seen>();
  useEffect(() => {
    let stopped = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      let number: string | undefined;
      const answer = await askServer(`${COMPANIES_PATH}/${id}`, isCompanyAnswer, (fault) => { number = numberOf(fault, 'app'); });
      if (stopped) return;
      setSeen(answer === 'not there' ? answer : { answer, number });
      if (answer !== 'not there' && answer?.state !== 'company') next = setTimeout(look, PAUSE);
    };
    void look();
    return () => { stopped = true; clearTimeout(next); };
  }, [id]);
  // Before the answer is there the tab is called as for a page that does not exist, so it tells nothing of its own.
  const name = seen && seen !== 'not there' && seen.answer?.state === 'company' ? seen.answer.name : undefined;
  useEffect(() => { document.title = wording.tab(name ?? wording.notThere.name); }, [name]);
  return <CompanyView seen={seen} />;
}

/** Its four forms: still loading, not there, the company, and "cannot be reached" with the number of the fault. */
export function CompanyView({ seen }: { seen: Seen | undefined }) {
  if (seen === undefined) return <Page live><Loading>{wording.loading}</Loading></Page>;
  if (seen === 'not there') return <NotThere />;
  if (seen.answer?.state === 'company') return <Page live title={seen.answer.name} sub={wording.company.line} />;
  return <Page live title={wording.away.title}><WentWrong trying more={seen.number && wording.fault.number(seen.number)}>{wording.away.line}</WentWrong></Page>;
}
