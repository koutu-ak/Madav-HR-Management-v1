Step 5: Setting up a company

Build: Madav HR, stage 1, company and people. Its status file: `docs/status.md`.

## 1. Why

Step 5 of the plan, `docs/plan/005-setting-up-a-company.md`. "Needs an expert to set up" must never happen. It is also the first time the app makes a company by itself.
Read that step, decisions 16, 17 and 28, "What is always true" in `docs/blueprint.md`, and `docs/reference/README.md` with its pages on the records, companies, signing in, the log, emails, screens and walks. No other step.

## 2. What the owner will see

- In the trial version: an invitation to a new made-up company, its email on the page of trial emails, and three plain questions, one after the other. Then the app is there, empty, with a short list of next things to do.
- Without an invitation, a friendly page that says how to ask for one.

## 3. What to build

- Invitations of a company, made by us alone: an email address, a key of real chance that works once and ends after 14 days, and can be taken back. Its mark alone stands in the records, and it is found by that mark, never listed by the app's role.
  In the trial version a page makes one. In the real app there is no page for it yet: a program run by hand makes one, and `docs/reference/` says how. No door of the real server makes an invitation.
- Whoever presses the link signs in with the code by email, as everybody does (`docs/reference/signing-in.md`), with the invited address. An account that is there already is used, and nothing tells a stranger which.
- Three questions: the company's name, its country, and about how many people. They are kept as they are answered, so that somebody who closes the browser goes on at the same one, also on another device.
- The company is made whole or not at all: the company, its settings, the first person, their entry, and the lines in the log. Two presses, two tabs or two copies of the app make one.
  The app's role may make a company only out of an invitation that holds, and PostgreSQL itself keeps to that.
- Several legal companies in one account (decision 16): the records are ready for it, and nothing of it is shown yet. Say in the reference page how a later step adds the second one.
- The country sets the currency, the form of dates and numbers, and the time zone; each can be changed. They come from data under a free licence or from Node.js itself, never from a list typed by hand. The core names no country and no country's rule. Countries stand in the person's words, can be searched, and a country of several time zones asks for one.
- The first person is the first HR person, and can hand this over to somebody else who has an entry. Nobody is left without one: the last cannot give it away to nobody. Rights come with step 6: until then the mark "first person" opens what it opened before, now also in the real app, the log among it.
- The list of next things: places, teams, people, inviting. Each goes away when it is done or put away, and can be brought back. What is not built yet says so plainly and cannot be pressed.
- A page for the company's settings: its name, its country and what follows from it. Every change is an act in the log, and so are letting somebody in and ending an entry, which write none yet.
- Limits: many sign-ups or invitations tried from one place are slowed down. A made-up forwarding address does not get round it, and nobody else is held up for long by it.
- The made-up companies of `npm start`, the tests and the trial version are made by this same way from now on, as far as older checks allow it. Name what you leave.
- True afterwards: the parts' own `CLAUDE.md`, a page `docs/reference/setting-up.md` that tells a later step how to add a setting and an entry of the list, with its line in `docs/reference/README.md`, and `README.md`.

## 4. What not to do, and who else is in these files

- No places and teams, no roles, no inviting of staff, no paying, no logo of the company. They are steps of their own.
- Another piece of work on signing in, or on the place at Render, may run beside yours. The coordinator tells you which files are its own, and who takes which change number. Merge `main` once more right before the end.
- `CLAUDE.md` and `AGENTS.md` at the top, `docs/status.md`, `docs/plan/`, `docs/pages/`, `docs/decisions.md` and the report are not yours.
- The repository is public: made-up companies and people alone, addresses at `example.com`, and no secret.

## 5. The checks

- `npm run types`, `node tools/check-shape.mjs`, `node --test "<part>/test/*.test.ts"` for each part you touched, all walks, and the trial of the changes.
- A check that fails without it for each line of "Good looks like" and "Ifs and buts", and for each guard above: take each away once and show what turns red.
- The new company sees nothing of any other, and no other anything of it, by every door and by hand-written SQL as the app's role.
- The whole way in under five minutes, by keyboard alone and on a phone, in light and dark. A name of one letter, of 200 letters, in other writings, and with signs a program could trip over.
- Then push, with a commit of your own on the branch. Every run on GitHub has to be green on your last commit.

## 6. The report

To the coordinator, session_013KVeDjp88mLmyDa3tG8cfd, with `send_message`, ten lines at most: how to try it, the checks with their counts, what was red and what you did about it, and what is broken, unfinished or not checked.
The details go into the pull request, titled "Step 5: Setting up a company". Open it as a draft, and mark it ready when the checks pass.

## 7. The model

`claude-opus-5-6` at `high`. More than the least, because here the app itself makes a new closed-off company, and every customer begins with it.
