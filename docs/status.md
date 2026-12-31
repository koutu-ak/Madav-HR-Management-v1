# Status

Rewritten at every step, never added to. What it no longer needs moves to `docs/history/`.
One file a build: a second build has its own, `docs/status-<build>.md`, with these same parts.
It is for agents. The owner reads his own page, which takes "In one line" and "Waiting for the owner" from here (the skill `status-report`).

- The report's link: https://claude.ai/artifact/UUHyf45U9TFioEq63tSSgc
- The mock-up, with its files in `docs/materials/mock-up/`: https://claude.ai/artifact/SNff5MFkTAGtKH83TxMgA3

## In one line

Step 56, the base of the app, is done: a page with a greeting that comes from the records. Now two steps are built at once: step 57, changing the records safely, and step 58, trying every screen in a real browser.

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

Found on the way, for the brief of step 60: a lost connection writes a very long line into the log (`apps/server/src/server.ts`), and `npm audit` names two moderate warnings in `@fastify/static` 11.0.0, with no newer version yet.

## Running

- Step 57, Changing the records safely: branch `claude/step-57-changing-the-records-safely`, brief `docs/briefs/057-changing-the-records-safely.md`, session_013KVeDhC59qR1QYSug6s4NR, started 31 December 2026, 01:20 UTC.
  Pull request #16, commit ad9c191, is with a reviewer.
- Step 58, Trying every screen in a real browser: branch `claude/step-58-trying-every-screen-in-a-real-browser`, brief `docs/briefs/058-trying-every-screen-in-a-real-browser.md`, session_013KVeDhbejzVEbYC5AnLd2e, started 31 December 2026, 01:20 UTC.
  Pull request #15, commit 2648fee, is with a reviewer. The walks stand in `apps/web/test/walks/`, so that `tools/old-checks.mjs` holds them.

## What comes next

Step 1, once step 58 is merged. Its brief is written. Then step 60, once step 57 is merged; its brief is written too. Then steps 61 and 4.

Before every merge of a branch that changes the records: `main` is merged into it first and the runs are green after that. Two branches can carry the same change number and both be green.

## The short list of the handover

(filled in at each handover, as the skill `handoff` says)

## Waiting for the owner

### 1. How may the agent see how madavai signs people in?

You decided that this app is inside madavai, with one sign-in. The madavai repository cannot be opened from here. The next steps do not wait for this, but steps 2, 3, 5, 62 and 65 do.

- **Give this GitHub account read access to the madavai repository** (recommended). For: the agent sees for itself what is there, and nothing is guessed. Against: somebody has to grant it on GitHub.
- **Let somebody who built madavai describe it**. For: no access needed. Against: a description can be incomplete or behind.

### 2. The lock on main, which you switch on

You chose to switch it on. In the repository: Settings, then Branches, a rule for `main` that asks for a pull request and for the check named `checks`.

### 3. Two lines in the locked settings

- **Write them in** (recommended): "The full walk" becomes `npm run walks`, and "Screens" names `apps/web/src/**` and `packages/ui/src/**`. For: the checks then also find a colour written by hand. Against: none known.
- **Leave them open**. For: nothing changes. Against: nobody notices a hand-written colour.

## Questions waiting for their step

- Before step 59: which hosting service exactly, with its price at that time.
- Before step 75: from which address and with which service emails are sent. The trial version needs neither.
- Which country gets the first pack? Asked before the first pack is planned.
- Which signing service, and who pays for it: Madav or the company? Asked before it is planned.
- What is the app called for customers? Asked before it is shown in public.
- How do companies pay, and how much? Asked before real companies come in.
- In which region is the data stored? Asked together with the first company, step 47.
