# Status

Rewritten at every step, never added to. What it no longer needs moves to `docs/history/`.
One file a build: a second build has its own, `docs/status-<build>.md`, with these same parts.
It is for agents. The owner reads his own page, which takes "In one line" and "Waiting for the owner" from here (the skill `status-report`).

- The report's link: https://claude.ai/artifact/UUHyf45U9TFioEq63tSSgc
- The mock-up, with its files in `docs/materials/mock-up/`: https://claude.ai/artifact/SNff5MFkTAGtKH83TxMgA3

## In one line

Six steps are done, the newest is step 4, companies closed off from each other. Step 63, the log of who did what, is being built. Signing in waits for your word on the emails, and the link where you try the app waits for your choice of a hosting service.

## Which build

Madav HR, the first version, stage 1: company and people. The owner, 31 December 2026: "I want build to start in new session as coordinator" (decision 24).

- 94 steps in six stages stand in `docs/plan/`. In stage 1, steps 59 and 75 wait for one answer each. The app has a sign-in of its own (decision 28).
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
- Step 57, Changing the records safely: pull request #16, 31 December 2026.
- Step 1, The frame of the app: pull request #18, 31 December 2026.
- Step 60, Knowing when something breaks: pull request #20, 31 December 2026.
- Step 4, Companies closed off from each other: pull request #23, 31 December 2026.

Found on the way: `npm audit` names two moderate warnings in `@fastify/static` 11.0.0, with no newer version yet.
For the brief of step 59: with `NODE_ENV=development` in the shell, `buildPage` makes React's development version. What is put online has to force the real one.
The records need two roles, made by hand once at the service (`docs/reference/records.md`), and the setting `SHAPE_DATABASE_URL`. Something outside has to ask `/api/health`.
Both addresses of the records go straight to PostgreSQL, never through a pooler.
For the brief of step 75: its sender goes in as `tellAlarm`. While the records are away, each copy of the app tells the same alarm.
For the brief of step 76: the app's role cannot list the companies, so old lines of the log go, and its marks are checked, only for companies somebody has used since the start.
For the brief of step 61: only a mark of the log that is kept elsewhere shows a chain that a superuser worked out anew.

## Running

- Step 63, The log of who did what: branch `claude/step-63-the-log-of-who-did-what`, brief `docs/briefs/063-the-log-of-who-did-what.md`, session_013KVeDhVwS6FMbscBfJnWyD, started 31 December 2026, 17:20 UTC.
  Pull request #25: the review of commit 228b52c found three gaps (two changes of the keeping time at once, one test in the way of later steps, too much promised).
  They are mended in 885d42f. The second review found two small ones: a field after a lost answer, and the time of the book. Mended in 950e03d, where two more small things came out; the worker mends them, and the reviewer looks at those alone.

## What comes next

Step 59 as soon as the owner has chosen the hosting service: the question stands on that step, and its turn has come. Step 61 waits for step 59, because how the records are saved all the time depends on the service.
Step 75, sending emails, can start as soon as the owner agrees to trial emails first; its brief is written. Step 2, signing in, waits for it, and step 5 for step 2.
To set step 59 up, the session needs the service's hosts in its network settings and a key, asked for with `request_credential`.

Before every merge of a branch that changes the records: `main` is merged into it first and the runs are green after that. Two branches can carry the same change number and both be green.

## The short list of the handover

(filled in at each handover, as the skill `handoff` says)

## Waiting for the owner

### 1. The lock on main, which you switch on

You chose to switch it on. In the repository: Settings, then Branches, a rule for `main` that asks for a pull request and for the three checks named `checks`, `walks` and `records`.

### 2. Two lines in the locked settings

- **Write them in** (recommended): "The full walk" becomes `npm run walks`, and "Screens" names `apps/web/src/**` and `packages/ui/src/**`. For: the checks then also find a colour written by hand. Against: none known.
- **Leave them open**. For: nothing changes. Against: nobody notices a hand-written colour.

## Questions waiting for their step

- Before the first step with a main button: the theme's white on its blue is 2.5 to 1, below the usual 4.5 to 1. Keep the theme's button (advised), or ask the theme's owner for a darker blue?
- Before step 75: from which address and with which service emails are sent. The trial version needs neither.
- Which country gets the first pack? Asked before the first pack is planned.
- Which signing service, and who pays for it: Madav or the company? Asked before it is planned.
- What is the app called for customers? Asked before it is shown in public.
- How do companies pay, and how much? Asked before real companies come in.
- In which region is the data stored? Asked together with the first company, step 47.
