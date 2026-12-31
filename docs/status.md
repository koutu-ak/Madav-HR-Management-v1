# Status

Rewritten at every step, never added to. What it no longer needs moves to `docs/history/`.
One file a build: a second build has its own, `docs/status-<build>.md`, with these same parts.
It is for agents. The owner reads his own page, which takes "In one line" and "Waiting for the owner" from here (the skill `status-report`).

- The report's link: https://claude.ai/artifact/UUHyf45U9TFioEq63tSSgc
- The mock-up, with its files in `docs/materials/mock-up/`: https://claude.ai/artifact/SNff5MFkTAGtKH83TxMgA3

## In one line

Steps 56 and 58 are done: the base of the app, and a check that opens it in a real browser with every change. Step 57, changing the records safely, is being reviewed a second time, and step 1, the frame with its menu, is being built.

## Which build

Madav HR, the first version, stage 1: company and people. The owner, 31 December 2026: "I want build to start in new session as coordinator" (decision 24).

- 94 steps in six stages stand in `docs/plan/`. In stage 1, steps 59 and 75 wait for one answer each. Steps 2, 3, 5, 62 and 65 are planned anew, because madavai does the signing in (decision 27).
- The stages 2 to 6 are agreed and for Next. Each is read back to the owner before it begins.
- Stability comes before everything else (decision 15).
- The agent opens and merges pull requests itself, once they are reviewed, tested and green (decision 11). Going live waits for the owner's yes.
- The tests run on GitHub, not all of them in the session (decision 13): push, and read the runs `parts` and `checks`.
- The owner is new to Claude and likes plain words, short tables, a picture where it helps, and questions with choices, a few at a time.

## Who coordinates

session_013KVeDjp88mLmyDa3tG8cfd, on the branch `claude/coordinator-stage-1`, since 31 December 2026. The first coordinator of this build.

## Merged

- Step 56, The base of the app: pull request #13, 31 December 2026.
- Step 58, Trying every screen in a real browser: pull request #15, 31 December 2026.

Found on the way, for the brief of step 60: a lost connection writes a very long line into the log (`apps/server/src/server.ts`), and `npm audit` names two moderate warnings in `@fastify/static` 11.0.0, with no newer version yet.

## Running

- Step 57, Changing the records safely: branch `claude/step-57-changing-the-records-safely`, brief `docs/briefs/057-changing-the-records-safely.md`, session_013KVeDhC59qR1QYSug6s4NR, started 31 December 2026, 01:20 UTC.
  Pull request #16: the review of commit ad9c191 found seven gaps in the check for lost information. They are mended in commit cc6aa1e. The second review found two small ones, mended in cc885cf, which the reviewer looks at a last time.
- Step 1, The frame of the app: branch `claude/step-1-the-frame-of-the-app`, brief `docs/briefs/001-the-frame-of-the-app.md`, session_013KVeDkqjQ26K3faUC7QcDg, started 31 December 2026, 01:52 UTC.
  Pull request #18, commit 0919251, is with a reviewer. It shares four files with #16: whichever merges second merges `main` first.

## What comes next

Step 60, once step 57 is merged; its brief is written. Then steps 61 and 4.

Before every merge of a branch that changes the records: `main` is merged into it first and the runs are green after that. Two branches can carry the same change number and both be green.

## The short list of the handover

(filled in at each handover, as the skill `handoff` says)

## Waiting for the owner

### 1. How may the agent see how madavai signs people in?

You decided that this app is inside madavai, with one sign-in. The madavai repository cannot be opened from here. The next steps do not wait for this, but steps 2, 3, 5, 62 and 65 do.

- **Give this GitHub account read access to the madavai repository** (recommended). For: the agent sees for itself what is there, and nothing is guessed. Against: somebody has to grant it on GitHub.
- **Let somebody who built madavai describe it**. For: no access needed. Against: a description can be incomplete or behind.

### 2. The lock on main, which you switch on

You chose to switch it on. In the repository: Settings, then Branches, a rule for `main` that asks for a pull request and for the two checks named `checks` and `walks`. A third, `records`, is added once step 57 is merged.

### 3. Two lines in the locked settings

- **Write them in** (recommended): "The full walk" becomes `npm run walks`, and "Screens" names `apps/web/src/**` and `packages/ui/src/**`. For: the checks then also find a colour written by hand. Against: none known.
- **Leave them open**. For: nothing changes. Against: nobody notices a hand-written colour.

## Questions waiting for their step

- Before the first step with a main button: the theme's white on its blue is 2.5 to 1, below the usual 4.5 to 1. Keep the theme's button (advised), or ask the theme's owner for a darker blue?
- Before step 59: which hosting service exactly, with its price at that time.
- Before step 75: from which address and with which service emails are sent. The trial version needs neither.
- Which country gets the first pack? Asked before the first pack is planned.
- Which signing service, and who pays for it: Madav or the company? Asked before it is planned.
- What is the app called for customers? Asked before it is shown in public.
- How do companies pay, and how much? Asked before real companies come in.
- In which region is the data stored? Asked together with the first company, step 47.
