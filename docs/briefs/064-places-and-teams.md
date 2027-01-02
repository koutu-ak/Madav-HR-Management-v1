Step 64: Places and teams

Build: Madav HR, stage 1, company and people. Its status file: `docs/status.md`.

## 1. Why

Step 64 of the plan, `docs/plan/064-places-and-teams.md`. Rights, news, task lists and figures all go by place and team.
Read that step, decision 16, "What is always true" in `docs/blueprint.md`, and `docs/reference/README.md` with its pages on the records, companies, setting up, the log, screens and walks. No other step.

## 2. What the owner will see

- In the list of next things, "places" and "teams" can be pressed now. A page for each: add, rename, close, and for teams which one stands above.
- A group adds a second legal company. From then on each person has one of them. With only one, nobody ever sees the question.

## 3. What to build

- Places, each with a name and its country; teams, each with a name and, if there is one, a team above it; further legal companies, as `docs/reference/setting-up.md` says. All by the rules of `docs/reference/companies.md`, with keys that carry the company, so that a team of one company can never stand under one of another. PostgreSQL holds it.
- The country of a place brings its time zone, by the same way as the company's (`followsFrom`). A later step asks a place for its time zone.
- No team under itself, also not in a circle over several, also when two people change two teams at the same moment. PostgreSQL holds this, not the page alone.
- Two with the same name: the app asks whether it is meant, and both are allowed. It looks for the same name whatever the capitals, blanks and accents.
- Renaming: the new name stands everywhere at once. What a name was on a day can be asked, for the history of a record (step 9): nothing of an old name is lost.
- Closing, never deleting: a closed one cannot be chosen any more, is shown where it was used, and can be opened again. A team with open teams under it asks where those go.
- People: until the employee record comes (step 8), a person is who has an entry in the company. Each can be given a legal company, a place and a team, on a simple page. It holds what is so today alone: the days and the history come with step 9, so build it so that days can be added without losing anything. Each such change is an act in the log.
  When a second legal company is added, everybody has the one there was, and nobody is ever without one. Closing a legal company, a place or a team that still has people asks where they go first, and moves them in the same transaction as the closing.
- Who may do it: the first person, as with the settings, until rights come with step 6.
- Every act in the log, by `docs/reference/log.md`: added, renamed, moved, closed, opened again, and somebody given another one.
- Many of them: 300 teams in six levels and 200 places stay quick and can be searched, on a phone too. Long names and names in other writings do not break the page.
- The made-up companies get a few places and teams of their own, by the same way the app makes them.
- An answer that gets lost on its way back: every press of this step asks afterwards what holds, and says it, as `docs/reference/log.md` has it. Make that one shared way in `apps/web`, and use it for the last of the three questions of setting up too: there the page says "That did not work" today, though the company was made.
- True afterwards: the parts' own `CLAUDE.md`, a page `docs/reference/places-and-teams.md` that tells a later step how to ask for them, how to point to one, and how it says that it uses one (for closing), with its line in `docs/reference/README.md`, and `setting-up.md` where it speaks of several legal companies.

## 4. What not to do, and who else is in these files

- No manager and nobody who leads a team, no job, no record, no rights, no days. No drawing of the teams: it is step 74.
- The next change number is 0009, and it is yours. Another piece of work on signing in may run beside yours. The coordinator tells you which files are its own, and who takes which change number. Merge `main` once more right before the end.
- `CLAUDE.md` and `AGENTS.md` at the top, `docs/status.md`, `docs/plan/`, `docs/pages/`, `docs/decisions.md` and the report are not yours.
- The repository is public: made-up companies and people alone, and no secret.

## 5. The checks

- `npm run types`, `node tools/check-shape.mjs`, `node --test "<part>/test/*.test.ts"` for each part you touched, all walks, and the trial of the changes.
- A check that fails without it for each line of "Good looks like" and "Ifs and buts", and for each guard above: take each away once and show what turns red.
- At the same moment: two that close a circle, one that closes a team while another puts somebody into it, two that close the last two legal companies. Nobody is left without what they must have.
- The gate stays under its 150 seconds.
- Then push, with a commit of your own on the branch. Every run on GitHub has to be green on your last commit.

## 6. The report

To the coordinator, session_013KVeDjp88mLmyDa3tG8cfd, with `send_message`, ten lines at most: how to try it, the checks with their counts, what was red and what you did about it, and what is broken, unfinished or not checked.
The details go into the pull request, titled "Step 64: Places and teams". Open it as a draft, and mark it ready when the checks pass.

## 7. The model

`claude-opus-5-6` at `medium`, the least that is allowed: the ways are laid by the steps before it, and this one follows them.
