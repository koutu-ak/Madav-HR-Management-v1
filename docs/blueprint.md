# Blueprint

> What we build, and in which order: six chapters, the same in every project. The procedure is the skill `make-blueprint`.
> Each chapter says what it is about, what to write there, and what belongs elsewhere. Those lines (they begin with ">") stay when the chapter is filled in.
> The owner reads it all as one page, `docs/status-report.html`. Chapters 1 to 3 are written here, in his words. Chapters 4 to 6 are kept in the places they name, and nothing is written under them here.

## 1. What it is

> **What it is about.** The idea: what we build, who will use it, and what gets better for them.
> **Write here.** One to three sentences. Then two short lines: **Who uses it**, and **Why**, the problem it takes away.
> **Not here.** What it can do goes to chapter 2, how it is built to chapter 3, single wishes to chapter 5.

(not answered yet)

## 2. Finished when

> **What it is about.** Where this version ends. The build stops when every line of "It is finished when" holds.
> **Write here.** What a person can do then, one to five lines, each something to try. Then what we leave out on purpose, a line each.
> **Not here.** The details of one wish go to its step in chapter 5. An idea for later is a step for Later.

### It is finished when

(not answered yet)

### Not in this version

- Leave requests, such as holiday and sick days. They come right after this version.
- Signing the offer through an outside service. A signed copy is uploaded.
- Languages other than English, and packs for single countries.
- AI help in hiring, invited helpers from outside, and the company's own sign-in.
- Working out pay and tax, and performance reviews.

## 3. How it works

> **What it is about.** The main parts, and the rules that hold for everything we build.
> **Write here.** Each big part with one sentence on what it does (a small project has none). Then what is always true, a line each: on every screen, for all data, for every person.
> **Not here.** A rule for one wish stands on its step in chapter 5. Why we chose something goes to chapter 4. The details of a big project go into `docs/reference/`.

### The main parts

(not answered yet)

### What is always true

- Many companies share one app, and nobody ever sees the people of another company.
- The app works in any country. What one country alone needs stands in its own pack, never in the core.
- Sign-in and data protection are real from the first step. Only made-up people are in the app until the owner says that real ones may come in.

## 4. Decisions

> **What it is about.** What is settled, and why, so that nobody opens it again.
> **Write here.** Each choice between two or more ways, one line with its date. A big one, hard to undo or long discussed, also gets a page: what we looked at, what we chose, and what we turned down.
> **Not here.** Something to build is a step in chapter 5. A choice that is still open goes to chapter 6. What the agent advised is no decision until the owner says yes.

Kept in `docs/decisions.md` and `docs/adr/` (the skill `record-decision`).

## 5. The plan

> **What it is about.** Everything that is built, in its order. A stage is a part of the way that ends with something to try. A step is one thing, built in one go, and its number is its name for good.
> **Write here.** Each wish and requirement as a step: what was asked for, why, how to tell that it is right, and what happens when something goes wrong.
> **Not here.** What holds for every step goes to chapter 3. How it is made in code belongs to the brief of the step.

Kept in `docs/plan/`, a small file for each step (the skill `capture-observation`).

## 6. Open questions

> **What it is about.** What still waits for the owner's decision, and nothing else.
> **Write here.** One question at a time, with the choices, what speaks for and against each, and the one the agent advises.
> **Not here.** What the agent can find out by itself. An answered question leaves this chapter: the answer goes to chapter 1, 2, 3, 4 or 5.

Kept on the step it is about, under "Still open". A question about no single step: `docs/status.md`, "Waiting for the owner".
