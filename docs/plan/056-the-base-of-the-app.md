# 56. The base of the app

- State: Done
- When: Now
- Stage: 1. Company and people
- Agreed: 30 December 2026, "Agreed, on to stage 2"

## What we agreed

- One page opens in the browser and shows a greeting that comes from the records, not from the page itself.
- The app is made of clear parts: the screens, the rules, the records, and what they share. No part reaches into another except through its front door.
- It starts with one command on any computer, with made-up information in it.
- The set-up example of the project is taken away, because this takes its place.

## Why you want it

A weak base makes every later step shaky. A small one that is right from end to end can carry the rest.

## Good looks like

- Start the app and open the page: the greeting is there.
- Change the greeting in the records: the page shows the new one.
- Every part is tested on a machine of its own on GitHub, and all are green.

## Ifs and buts

- The records cannot be reached: the page says so in plain words and tries again. It never stays white.
- Two people open it at once: both get their answer.
- A setting is missing at the start: the app does not start, and says which one.

## Not included

- Signing in, companies and the menu. They are steps of their own.

---

## How we got there

### You asked

30 December 2026: "for each steps create a detailed step document as per template guidelines. Are steps too big for one worker session, if so i want you to breake into smaller steps whereever you feel appropriate. Always ensure stability of solution is priority over anything."

### Agent understood

One small app that runs from end to end: a screen asks the rules, the rules ask the records, and an answer comes back. Everything later stands on it.

### Options and advice

New, and added by the agent: the ground every other step stands on.
What the owner named stands under "You asked". The other details above are the agent's advice, for the owner's yes.

### Turned down, and why

None.

### Still open

None.

## Reference

All requirements: `docs/pages/requirements.md`. What it is made with: `docs/pages/hr-proposal.md`, "What it is made with".

## Tried

31 December 2026, by a reviewer who did not build it, on commit dad3b17, in a browser at computer and phone width, light and dark:

- Started the app in a fresh copy and opened the page: the greeting was there.
- Changed the greeting in the records and reloaded: every open page showed the new one. It was still there after a restart.
- Every part ran on its own machine on GitHub, all green.
- Took the records away: the page said so in plain words and tried again every few seconds. Brought them back: the greeting returned within 3 seconds, without a reload.
- Opened four pages at once: each got the greeting.
- Started the server without a setting: it did not start, and named the missing one.
- Not tried: Windows, a Mac and a real phone.
