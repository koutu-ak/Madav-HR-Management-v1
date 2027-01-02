// Makes an invitation with its email. Nobody else makes one: the trial version's own door (src/trial.ts), and the program somebody of us runs by hand (src/invite.ts).
import type { Invitations } from '@madav-hr-management-v1/records';
import { invitationKeyOf, invitationLink, letters } from '@madav-hr-management-v1/shared';
import { emailOf } from './emails.ts';
import { markOf, newKey } from './who.ts';

/** `app`: where people open the app. Gives back the link, which opens the invitation, and until when it holds. */
export async function invite(invitations: Pick<Invitations, 'invite'>, address: string, app: string): Promise<{ link: string; until: Date }> {
  const key = newKey();
  const link = invitationLink(app, key);
  return { link, until: await invitations.invite(markOf(key), address, (until) => emailOf('company-invited', address, letters['company-invited']({ link, until }))) };
}

/** Undefined: this is no link of an invitation. False: it is over already, or never was. */
export async function takeBack(invitations: Pick<Invitations, 'takeBack'>, link: string): Promise<boolean | undefined> {
  const key = invitationKeyOf(link);
  return key === undefined ? undefined : invitations.takeBack(markOf(key));
}
