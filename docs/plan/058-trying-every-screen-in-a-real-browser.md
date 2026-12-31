# 58. Trying every screen in a real browser

- State: Done
- When: Now
- Stage: 1. Company and people
- Waits for: 56
- Agreed: 30 December 2026, "Agreed, on to stage 2"

## What we agreed

- A check opens the app in a browser on GitHub, on a computer screen and on a phone screen, in light and dark.
- When a check fails, a picture of the screen is kept with it.
- Each later step adds its own walk through its screens.
- The walks run side by side on several machines, so that they stay quick.

## Why you want it

Tests of single parts can all be green while the screen does not work. This looks at what a person sees.

## Good looks like

- Open a pull request: the walk through the greeting page is green, in four forms.
- Break the page on purpose: the walk is red, with a picture.

## Ifs and buts

- A walk fails once and passes the next time: it counts as a fault to be found, and is never ignored.
- A screen is wider than the phone: the walk is red.

## Not included

- How many people can use it at once. That is step 96.

---

## How we got there

### You asked

30 December 2026: "for each steps create a detailed step document as per template guidelines. Are steps too big for one worker session, if so i want you to breake into smaller steps whereever you feel appropriate. Always ensure stability of solution is priority over anything."

### Agent understood

GitHub opens the app in real browsers and presses the buttons as a person would, on every change.

### Options and advice

New, and added by the agent: stability: single tests can be green while a screen is broken.
What the owner named stands under "You asked". The other details above are the agent's advice, for the owner's yes.

### Turned down, and why

None.

### Still open

None.

## Reference

All requirements: `docs/pages/requirements.md`.

## Tried

31 December 2026, by a reviewer who did not build it, on commit 2648fee:

- Pull request 15: the walk through the greeting page was green in all four forms on GitHub.
- Broke the page in a copy in eleven ways: each time the walk was red, with a picture. On GitHub a red run kept its pictures for 14 days.
- There is no second try: a walk that fails once stays red. None failed by chance.
- Made the page wider than the phone: red on the phone, green on the computer.
- Not tried: opening a kept picture from GitHub itself, a Mac, and Windows, where the walks do not run.
