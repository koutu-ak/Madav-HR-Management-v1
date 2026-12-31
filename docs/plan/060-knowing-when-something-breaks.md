# 60. Knowing when something breaks

- State: Done
- When: Now
- Stage: 1. Company and people
- Waits for: 56
- Agreed: 30 December 2026, "Agreed, on to stage 2"

## What we agreed

- Every fault is written down with its time, its place in the app and a short number.
- The person sees a plain sentence with that number and what to do next, never a technical text.
- Names, pay, ID numbers and other private information never stand in these notes.
- A page for us shows whether the screens, the rules and the records are well. Small faults are collected there.
- The owner gets an email at once for serious things alone: the app is down, a backup fails, or information is at risk.

## Why you want it

A fault nobody hears of stays. Stability needs eyes.

## Good looks like

- Cause a fault on purpose: the screen says what happened with a number, and the note with that number is there.
- Search the notes for a made-up person's name or pay: nothing is found.
- Switch the records off: the health page says so within a minute.

## Ifs and buts

- The same fault comes a thousand times: it is one note with a count, not a thousand messages.
- The place for the notes is full or away: the app works on.

## Not included

- The log of what people did in the app. That is step 63.

---

## How we got there

### You asked

30 December 2026: "for each steps create a detailed step document as per template guidelines. Are steps too big for one worker session, if so i want you to breake into smaller steps whereever you feel appropriate. Always ensure stability of solution is priority over anything."
30 December 2026, chosen: "You, only for serious things".

### Agent understood

When something goes wrong, we hear of it before the customer writes, and the person at the screen is told plainly.

### Options and advice

New, and added by the agent: stability: a fault nobody hears of stays.
What the owner named stands under "You asked". The other details above are the agent's advice, for the owner's yes.

### Turned down, and why

An email for every fault: the serious one would be missed among them.

### Still open

None.

## Reference

All requirements: `docs/pages/requirements.md`.

## Tried

31 December 2026, by a reviewer who did not build it, in three rounds, the last on commit c1de8f4:

- Caused faults on purpose, on a computer and a simulated phone, light and dark: the screen said so in a plain sentence with a number, and the page for us listed that number.
- Put a made-up name, pay, ID number and email address into every place that takes words: none was found in the notes, the server's messages or on a screen.
- Switched the records off: the page for us said so within 10 seconds, and the alarm stood there after 40.
- The same fault two thousand times, in two copies of the app: one note with the count 2,000.
- Notes that could not be written, and records away for two minutes: the app worked on, and nothing of the count was lost.
- Not there yet: the email for serious things. It comes with step 75, which brings the emails.
- Not tried: a disk that is really full, and browsers other than Chromium.
