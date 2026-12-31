# 57. Changing the records safely

- State: Done
- When: Now
- Stage: 1. Company and people
- Waits for: 56
- Agreed: 30 December 2026, "Agreed, on to stage 2"

## What we agreed

- Every change to the shape of the records is a small numbered file that runs once, in order.
- GitHub tries every change on an empty set of records and on a filled one before it can merge.
- A change that would throw information away is refused, unless it is done in two safe goes.
- A new version works with the old shape for a while, so that an update never stops the app.

## Why you want it

Most serious failures of business apps come from a change to the records that went wrong.

## Good looks like

- Add a field in a test: the old information is still there, complete.
- A change that deletes a filled field: the check is red and says why.
- The list shows which changes have run, and when.

## Ifs and buts

- A change breaks off in the middle: nothing of it is kept, and the app runs on as before.
- Two copies of the app start at once: the change still runs only once.

## Not included

- Backups. They are step 61.

---

## How we got there

### You asked

30 December 2026: "for each steps create a detailed step document as per template guidelines. Are steps too big for one worker session, if so i want you to breake into smaller steps whereever you feel appropriate. Always ensure stability of solution is priority over anything."

### Agent understood

The shape of the records will change many times. Each change is written down, tried first, and never loses information.

### Options and advice

New, and added by the agent: stability: a change to the records is the most common serious failure.
What the owner named stands under "You asked". The other details above are the agent's advice, for the owner's yes.

### Turned down, and why

None.

### Still open

None.

## Reference

All requirements: `docs/pages/requirements.md`.

## Tried

31 December 2026, by a reviewer who did not build it, in three rounds, the last on commit cc885cf:

- Added a field in a trial on filled records: the old information was there, complete.
- A change that deletes a filled field was red on GitHub, and said why in plain words. About 90 other ways to lose information were tried: none got past the check.
- The list showed each change with the day and the time it ran.
- Broke a change off in the middle, and stopped the app hard four times: nothing of the change was kept, and the app ran on.
- Started two copies at the same moment, ten times: each change ran once.
- Not tried: very large tables, Windows and a Mac. The check does not see the version before writing on the new shape.
