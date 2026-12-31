import { wording } from '@madav-hr-management-v1/shared';
import { Button, Page } from '@madav-hr-management-v1/ui';
import { linkTo } from './address.ts';

/** An address that does not exist: a friendly page with the way back. */
export function NotThere() {
  const { title, line, back } = wording.notThere;
  return <Page title={title} sub={line}><Button {...linkTo('/')}>{back}</Button></Page>;
}
