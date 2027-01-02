# 75. Sending emails safely

- State: Done
- When: Now
- Stage: 1. Company and people
- Waits for: 60
- Agreed: 31 December 2026, "Trial emails, Render, write them in"

## What we agreed

- Every email first stands in a list, and is then sent. If sending fails, it is tried again for a day.
- The same message is never sent twice, also when the app starts anew in between.
- In the trial version emails go to a page inside the app, and never to a real address.
- Every email has a plain text form and the look of the Madav House theme.

## Why you want it

The sign-in, the tasks and the reminders all depend on it.

## Good looks like

- Ask for a test email: it stands on the page for trial emails within seconds.
- Switch the sending off, ask for one, and switch it on again: the email goes out once.

## Ifs and buts

- The address does not exist: it is marked, and HR can see that the person was not reached.
- A thousand emails at once: they go out in turn, and the app stays quick.

## Not included

- What the emails say. Each later step brings its own.
- Sending to real addresses. The service and the address are chosen before real people come in, and until then no alarm reaches you by email.

---

## How we got there

### You asked

30 December 2026: "for each steps create a detailed step document as per template guidelines. Are steps too big for one worker session, if so i want you to breake into smaller steps whereever you feel appropriate. Always ensure stability of solution is priority over anything."
31 December 2026, chosen: "Trial emails", before a real service.

### Agent understood

The app can send an email, knows whether it went out, and never sends one twice or to a wrong person.

### Options and advice

Taken out of step 2, which was too big for one worker session.
What the owner named stands under "You asked". The other details above are the agent's advice, for the owner's yes.

### Turned down, and why

Choosing a real service now: signing in would have waited until it was settled.

### Still open

None.

## Reference

All requirements: `docs/pages/requirements.md`.

## Tried

2 January 2027, by a reviewer who did not build it, in two rounds, the last on commit 6660ff6:

- Asked for a test email: it stood on the page for trial emails after 2.4 seconds.
- Switched the sending off, asked for one, and switched it on again: it went out once.
- An address that does not exist was marked "The person was not reached". HR's own screen for it comes with a later step.
- Six thousand emails at once: they went out in turn, and the app stayed quick. An email of another company went out within seconds.
- Stopped the app hard about ten times in the middle of a thousand emails, with three copies: each was delivered once, with a service that recognises an email it has had.
- Not tried: a real service, and real email programs.
