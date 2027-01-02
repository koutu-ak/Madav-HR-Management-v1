# 2. Signing in with a code by email

- State: Done
- When: Now
- Stage: 1. Company and people
- Waits for: 1, 4, 75
- Agreed: 30 December 2026, "Agreed, on to stage 2"

## What we agreed

- The person types their email address and gets a code of six digits that holds for ten minutes.
- The answer is the same whether the address is known or not, so that nobody can find out who works where.
- Somebody stays signed in for 12 hours, or 30 days on a device they call their own.
- "Sign out everywhere" ends all of them at once.

## Why you want it

No password to forget or steal. It suits shop and factory staff, who often have only a private address.

## Good looks like

- Type a made-up address, take the code from the page of trial emails, and the app opens.
- Use the same code again: it no longer works.
- Press "Sign out everywhere" on the phone: the computer is signed out too.

## Ifs and buts

- Five wrong codes: the sign-in waits for 15 minutes, and the person is told by email.
- The email comes late: a new code can be asked for after a minute, and only the newest one counts.
- Somebody who has left the company: they get no code.

## Not included

- Passwords are step 62. The second proof is step 3.

---

## How we got there

### You asked

30 December 2026, chosen: "Code by email" and "Email and password".
30 December 2026: "for each steps create a detailed step document as per template guidelines. Are steps too big for one worker session, if so i want you to breake into smaller steps whereever you feel appropriate. Always ensure stability of solution is priority over anything."
30 December 2026, chosen: "12 hours, or 30 days on own device".
31 December 2026: "this will part of madavai which is on typescript", and then chosen: "Inside madavai", with one sign-in for everything.
31 December 2026, later: "Can we do a separate sign in for this and not tie up with Madavai?"

### Agent understood

A person types their email, gets a code, and is in.

### Options and advice

It was too big for one worker session, so parts of it became steps 62 and 75.
What the owner named stands under "You asked". The other details above are the agent's advice, for the owner's yes.

### Turned down, and why

Asking every day, and a setting for each company: the first drives people away, the second invites a careless choice.
One sign-in together with madavai: chosen for some hours on 31 December 2026, then taken back by the owner.

### Still open

None.

## Reference

All requirements: `docs/pages/requirements.md`. The talk: `docs/pages/requirements-talk.md`, topic 8.

## Tried

2 January 2027, by a reviewer who did not build it, in three rounds, the last on commit ef2a128:

- Typed a made-up address, took the code from the page of trial emails, and the app opened: on a computer and a simulated phone, in light and dark, and with the keyboard alone.
- Used the same code again: it no longer worked.
- Pressed "Sign out everywhere" on the phone: the computer showed the sign-in page after 2.8 seconds.
- Typed five wrong codes: "Please try again in 15 minutes", and the email about it came.
- Asked for a new code after a minute: the old one was refused, and the newest opened the app.
- Let somebody leave: their open page turned into the sign-in page, and no code came any more.
- Found by sums: a stranger who tries for a whole year has a chance of about 16% at one address, and can hold up somebody in a new browser. Whether that changes is with the owner.
- Not tried: Render itself, real email programs and a real phone.
