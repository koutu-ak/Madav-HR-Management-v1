Step 75: Sending emails safely

Build: Madav HR, stage 1, company and people. Its status file: `docs/status.md`.
The owner chose trial emails first (decision 29). A real service adds one way of sending behind the same door later.

## 1. Why

Step 75 of the plan, `docs/plan/075-sending-emails-safely.md`. The sign-in, the tasks and the reminders all depend on it.
Read that step, "What is always true" in `docs/blueprint.md`, and `docs/reference/README.md` with its pages on the records, companies, faults, screens and walks. No other step.

## 2. What the owner will see

- In `npm start`, a page with the trial emails: to whom, when, the subject, and the email itself as it would look, on a computer and a phone, light and dark. A press asks for a test email, which stands there within seconds.

## 3. What to build

- A list of emails to send, in the records. An email is put on it in the same transaction as the act that causes it: both or neither. It belongs to a company by the rules of `docs/reference/companies.md`; one from us, such as an alarm, stands on the short list of what belongs to none, with its reason.
- Sending runs beside the answering. It takes from the list, one copy of the app at a time for each email, tries again with growing pauses for a day, then gives up and says so as a fault. A thousand at once go out in turn, and the app stays quick.
- Never twice: each email has a key of its own, which the sender hands on. Say plainly in the reference page what holds when the app dies between sending and writing it down, and choose what a person would mind least for each kind.
- An address that does not exist is marked, and that mark can be read by a later step.
- One door for the way of sending, handed in at the start. Now there is one way, the page for trial emails. Without a setting that names a way, the real server sends nothing, keeps the emails on the list and says so in its log. It never falls back to another way by itself.
- The trial page is there only in `npm start` and where a setting switches it on, as `/watch` is. It says that these are trial emails and that none was sent.
- The form of an email is written once: plain text and the look of the House theme, from its tokens, with the logo as it is. Read what email programs can show, in current documentation; a colour becomes a value there only by a program, never by hand. The words stand in `packages/shared`. A later step adds its kind of email there.
- An email may carry a code or a link that opens something. It is kept no longer than needed: once sent, the content is taken out of the list, and only to whom, when and what kind stay. In the trial the content stays for the page.
- Alarms: the sender is handed in as `tellAlarm` (`docs/reference/faults.md`). To which address they go is a setting. While the records are away, each copy of the app tells the same alarm, and there is no list to keep it: say what holds then.
- True afterwards: the parts' own `CLAUDE.md`, a page `docs/reference/emails.md` that tells a later step how to send one, with its line in `docs/reference/README.md`.

## 4. What not to do, and who else is in these files

- No real sending, no account at a service, no address of a real person. No sign-in, no invitations.
- The log (`docs/reference/log.md`) left one thing for this step: the email when its keeping time is made shorter. It goes to the made-up owner of the company.
- Step 59 runs at the same time. It has the settings for putting the app online, the lock in front of the trial version, and the one place the app takes its day from. Change number 0005 is yours; if step 59 needs one, it is 0006. Merge `main` once more right before the end.
- `CLAUDE.md` and `AGENTS.md` at the top, `docs/status.md`, `docs/plan/`, `docs/decisions.md` and the report are not yours.
- The repository is public: made-up people alone, addresses at `example.com`, and no secret.

## 5. The checks

- `npm run types`, `node tools/check-shape.mjs`, `node --test "<part>/test/*.test.ts"` for each part you touched, all walks, and the trial of the changes.
- A check that fails without it for each line of "Good looks like" and "Ifs and buts". Among them: two copies of the app and a thousand emails, each sent once; the app killed hard at every point of sending; a sender that hangs, refuses, or refuses later.
- The content of an email, and the address, are never in the server's log or in the notes about faults.
- Then push. Every run on GitHub has to be green on your last commit.

## 6. The report

To the coordinator, session_013KVeDjp88mLmyDa3tG8cfd, with `send_message`, ten lines at most: how to try it, the checks with their counts, what was red and what you did about it, and what is broken, unfinished or not checked.
The details go into the pull request, titled "Step 75: Sending emails safely". Open it as a draft, and mark it ready when the checks pass.

## 7. The model

`claude-opus-5-6` at `high`. More than the least, because "never twice, never lost" is easy to get nearly right.
