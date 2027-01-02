// Which invitations hold, and what the app may make of one: docs/reference/setting-up.md.
// A change says these rules word for word, and the check of the closed-off tables looks for them.

/** An invitation that holds. */
export const HOLDS = 'used is null and taken_back is null and until > now()';
/** An invitation is there for who names its mark, or the account that took it up. Once it has run out it goes, with its answers. */
export const INVITATION_RULE = {
  sees: "mark = decode(nullif(current_setting('madav.invitation', true), ''), 'hex') or account = nullif(current_setting('madav.account', true), '')::uuid",
  goes: 'until < now()',
};
/**
 * The app may make a company only out of an invitation that holds, for the account that took it up, and only that one company.
 * This rule binds the role of the app alone: whoever owns the tables can make an invitation anyway.
 */
export const MAKES_COMPANY = { role: 'madav_app', rule: `exists (select from company_invitation i
  where i.company = company.id and i.account = nullif(current_setting('madav.account', true), '')::uuid and i.used is null and i.taken_back is null and i.until > now())` };
