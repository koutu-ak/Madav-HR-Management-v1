# 63. The log of who did what

- State: Done
- When: Now
- Stage: 1. Company and people
- Waits for: 4
- Agreed: 30 December 2026, "Agreed, on to stage 2"

## What we agreed

- The log says who, what, when and for whom: signing in, changing rights, looking at a hidden number, sending out a file.
- Nobody can change or delete a line in it, not even we.
- Each company sets how long it is kept, at first 2 years. Older lines go by themselves, and only by that rule.
- HR and the owner can search it by person, by day and by kind.
- The value itself never stands in it: "changed the bank account", not the number.

## Why you want it

"No history or proof" was one of the four problems you named. It is also how a break-in is found.

## Good looks like

- Sign in, open the log: the sign-in stands there with its time.
- Search for one person: all that was done to their record is listed, the newest first.
- Try to change a line from outside: it is refused.

## Ifs and buts

- The log cannot be written: the act does not happen either, and the person is told to try again.
- Somebody makes the time shorter: the owner is told, and it counts only after 30 days.
- Years of lines: the page still opens at once and shows them bit by bit.

## Not included

- The history of a job and pay, which is part of the record. That is step 9.

---

## How we got there

### You asked

30 December 2026: "for each steps create a detailed step document as per template guidelines. Are steps too big for one worker session, if so i want you to breake into smaller steps whereever you feel appropriate. Always ensure stability of solution is priority over anything."
30 December 2026, chosen: "Company sets it, 2 years at first".

### Agent understood

Every important act is written down and cannot be changed afterwards.

### Options and advice

Taken out of step 10, which was too big for one worker session.
What the owner named stands under "You asked". The other details above are the agent's advice, for the owner's yes.

### Turned down, and why

Keeping it for 7 years or forever: hard to defend under privacy law.

### Still open

None.

## Reference

All requirements: `docs/pages/requirements.md`.

## Tried

31 December 2026, by a reviewer who did not build it, in four rounds, the last on commit ece70b9:

- Signed in as a made-up person and opened the log: the sign-in stood there with its time. The real sign-in comes with step 2.
- Searched by person, by day and by kind, and by all three: the right lines, the newest first.
- Tried to change, delete and slip in a line from outside: refused. One that a person with full control of the database forced in was found by the check, but for a few cases that `docs/reference/log.md` names; step 61 is to close them.
- Made the log fail in seven ways in the middle of an act: neither the act nor its line was kept, and the person was asked to try again.
- Made the time shorter, also two people at once: it stood in the log and on the page, and counted only after 30 days.
- Opened the log with 2 million lines: the records answered in 25 milliseconds.
- Not there yet: the email about a shorter time (step 75). Not tried: Safari and Firefox.
