Step 2: Signing in with a code by email

Build: Madav HR, stage 1, company and people. Its status file: `docs/status.md`.

## 1. Why

Step 2 of the plan, `docs/plan/002-signing-in-with-a-code-by-email.md`. From here on the app knows who somebody is, and every right of a later step leans on that.
Read that step, decision 28, "What is always true" in `docs/blueprint.md`, and `docs/reference/README.md` with its pages on the records, companies, the log, emails, faults, screens and walks. No other step.

## 2. What the owner will see

- A sign-in page: the email address, then the code of six digits, then the app opens as that person. The code stands on the page of trial emails.
- At the top of the app, who is signed in, and a way to sign out, here or everywhere.

## 3. What to build

- Who somebody is: an account has an email address and belongs to no company; which companies it may enter, and as which person, stands in a table of the company. Both by the rules of `docs/reference/companies.md`. An account may have several companies: after the code they choose one, see that one alone, and can change to another.
- The code: six digits from a source of real chance, for ten minutes, used once, the newest alone counts. Only a mark of it is kept, made so that the records alone do not give it away. It is bound to the browser that asked for it.
  Five wrong ones: the sign-in waits 15 minutes, and the person is told by email. A new code after a minute at the earliest. Say in the reference page how many guesses a stranger has in a day, over many addresses too, and that a stranger cannot lock the right person out for good.
- The same answer whether the address is known or not: the same words, form, time, and no sign in the emails page of a real app, in the log or in a fault. Measure the time.
- Staying signed in: 12 hours, or 30 days on a device the person calls their own. A key of real chance in a cookie that no script can read, sent only to us, only over a safe connection where there is one; its mark alone stands in the records, and it is a new one after signing in. Signing out ends it in the records, "sign out everywhere" all of them at once, on every copy of the app, within seconds.
- Every door of the server asks who is there, and a door nobody named as open is shut. The check of the doors (`apps/server/test/doors.ts`) is extended by adding: signed in, not signed in, signed in to the other company, signed out a moment ago.
- Nobody else's page may act in the name of somebody signed in: what changes something is refused when it comes from another place.
- What stood in for the sign-in until now: in `npm start`, being somebody by typing is replaced by really signing in with made-up addresses. `/watch`, the log and the trial pages: the first two open only to somebody signed in who may see them. Rights come with step 6: until then the made-up first person of a company may see the log, and the page for us stays behind its setting.
- The trial version: its lock in front stays as long as its page of trial emails shows the codes of everybody. Say so in `docs/reference/online.md`, and why.
- The log: signing in, signing out, sign out everywhere, and a wait after wrong codes are acts, added as `docs/reference/log.md` says. An address that is not known gets no line in any company's log.
- Somebody who has left a company gets no code for it, and one who is signed in is out at once. There is no leaving yet: build the mark that ends the entry, and test it.
- True afterwards: the parts' own `CLAUDE.md`, a page `docs/reference/signing-in.md` that tells a later step how to ask who is there, with its line in `docs/reference/README.md`, and `README.md`.

## 4. What not to do, and who else is in these files

- No password, no second proof, no setting up of a company, no invitations, no roles. They are steps of their own. No service or package from outside that signs people in, and nothing of madavai.
- Nobody else works on the code now. The next change number is 0007. Should another step start beside yours, the coordinator tells you which files are its own. Merge `main` once more right before the end.
- `CLAUDE.md` and `AGENTS.md` at the top, `docs/status.md`, `docs/plan/`, `docs/pages/`, `docs/decisions.md` and the report are not yours.
- The repository is public: made-up people alone, addresses at `example.com`, and no secret.

## 5. The checks

- `npm run types`, `node tools/check-shape.mjs`, `node --test "<part>/test/*.test.ts"` for each part you touched, all walks, and the trial of the changes.
- A check that fails without it for each line of "Good looks like" and "Ifs and buts", and for each guard above: take each away once and show what turns red.
- Two copies of the app at once: the same code used at the same moment opens once; five wrong tries spread over both count together.
- The sign-in by keyboard alone, on a phone, in light and dark; the code can be pasted, and a phone may offer it by itself.
- The code, the key in the cookie and the address are never in the server's log or in the notes about faults.
- Then push. Every run on GitHub has to be green on your last commit. Push your branch first with a commit of your own on it, never as a bare copy of `main`.

## 6. The report

To the coordinator, session_013KVeDjp88mLmyDa3tG8cfd, with `send_message`, ten lines at most: how to try it, the checks with their counts, what was red and what you did about it, and what is broken, unfinished or not checked.
The details go into the pull request, titled "Step 2: Signing in with a code by email". Open it as a draft, and mark it ready when the checks pass.

## 7. The model

`claude-opus-5-6` at `xhigh`. Far more than the least: this is the door of the whole app, and a small mistake in it opens everything.
