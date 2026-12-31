# Status

Rewritten at every step, never added to. What it no longer needs moves to `docs/history/`.
One file a build: a second build has its own, `docs/status-<build>.md`, with these same parts.
It is for agents. The owner reads his own page, which takes "In one line" and "Waiting for the owner" from here (the skill `status-report`).

- The report's link: https://claude.ai/artifact/UUHyf45U9TFioEq63tSSgc
- The mock-up, with its files in `docs/materials/mock-up/`: https://claude.ai/artifact/SNff5MFkTAGtKH83TxMgA3

## In one line

The building of stage 1, company and people, begins. A coordinating session takes over, and starts with step 56, the base of the app. Nothing can be tried yet.

## Which build

Madav HR, the first version, stage 1: company and people. The owner, 31 December 2026: "I want build to start in new session as coordinator" (decision 24).

- 94 steps in six stages stand in `docs/plan/`. In stage 1, 33 are Ready. Steps 59 and 75 wait for one answer each.
- The stages 2 to 6 are agreed and for Next. Each is read back to the owner before it begins.
- Stability comes before everything else (decision 15).
- The agent opens and merges pull requests itself, once they are reviewed, tested and green (decision 11). Going live waits for the owner's yes.
- The tests run on GitHub, not all of them in the session (decision 13): push, and read the runs `parts` and `checks`.
- The owner is new to Claude and likes plain words, short tables, a picture where it helps, and questions with choices, a few at a time.

## Who coordinates

(the new coordinator writes its own session here first)

## Merged

(nothing yet: each step by its number)

## Running

(nothing yet: the step by its number, its session, branch and pull request, a line each)

## The short list of the handover

(filled in at each handover, as the skill `handoff` says)

## Waiting for the owner

### 1. Shall GitHub refuse a merge while a check is red?

Only you can switch it on: the repository's Settings, then Branches, a rule for `main` that asks for a pull request and for the check named `checks`.

- **Switch it on** (recommended). For: a second lock, which holds even if an agent makes a mistake. Against: two minutes of your time.
- **Leave it off**. For: nothing to do. Against: only the agents' own rules guard `main`.

### 2. What is your first name?

The rules ask every session to begin its messages with it. It is written into the settings of the project once, which is public.

- **Tell it in the chat** (recommended). For: a missing name then shows you that a session has lost its rules. Against: it stands in a public file.
- **Use another word**. For: nothing personal in public, any word you like will do. Against: none.

## Questions waiting for their step

- Before step 56: which parts the app is laid out in, and what it is made with. New parts need the owner's yes (the skill `add-feature`). What was proposed: `docs/pages/hr-proposal.md`, "What it is made with".
- Before step 59: which hosting service exactly, with its price at that time.
- Before step 75: from which address and with which service emails are sent. The trial version needs neither.
- Which country gets the first pack? Asked before the first pack is planned.
- Which signing service, and who pays for it: Madav or the company? Asked before it is planned.
- What is the app called for customers? Asked before it is shown in public.
- How do companies pay, and how much? Asked before real companies come in.
- In which region is the data stored? Asked together with the first company, step 47.
