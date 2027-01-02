# server

What this part does: the one program that runs. It puts the other parts together, answers under `/api/`, and serves the built page.

- It holds no rule of the product and no SQL. It hands the records to the rules.
- `src/main.ts` is the app as it runs for real. `src/try.ts` is `npm start`, for trying alone.
- Settings come from the environment: `DATABASE_URL`, `HOST`, `PORT`, `PAGE_FOLDER`. One that is missing stops the start, by its name. None is filled in, and no value is ever shown.
- `APP_PASSWORD`: the app makes its own role with it, and works `DATABASE_URL` out from `SHAPE_DATABASE_URL`. `COMMIT`, or Render's own `RENDER_GIT_COMMIT`: what `/api/version` says.
- `TRIAL`: `on` makes it the trial version, and without it nothing of that is there. `TRIAL_PEOPLE`: who may open it. `docs/reference/online.md`
- `src/lock.ts` stands in front of the trial version, `src/trial.ts` holds its doors. The lock stays as long as the page of trial emails shows everybody's codes.
- Which day it is, is asked with `records.day()` and handed to the rules. Nobody looks at the clock for it.
- `render.yaml` is the place at Render. A line there that costs more waits for the owner's yes. `src/build.ts` builds the page for it, and `src/is-there.ts` looks after a merge whether the new version has arrived.
- Two settings may be missing. `SHAPE_DATABASE_URL` is the address of the role that changes the shape of the records. Without it the app changes nothing, and says so when a change has not run.
- `WATCH_PAGE`: `on` hands out the page for us at `/watch`, and missing means off. Only who is signed in gets it. **The step about rights takes this over.**
- `LOG_PAGE`: `on` opens the log of who did what, at `/log`, for the first person of a company alone. Missing means off: then `/api/log` answers 404. **The step about rights takes this over.**
- `EMAIL_WAY`: how emails are sent. `trial`: they stand on the page `/trial-emails` alone, and the app starts with it only on this computer or with `TRIAL`. Missing, none goes out, and the log says so. Another way is never taken by itself.
- `FRONT_DOORS`: how many doors of the hosting service stand before the app, from 0 to 5. Missing, none. Too high a number lets people make up where they come from: `docs/reference/setting-up.md`.
- `ALARM_EMAIL`: the address an alarm goes to. Missing, none becomes an email.
- With a role in `DATABASE_URL` that could see every company the server does not start: `src/role.ts`.
- A door takes the company from `own(request)`, never from the address. What is not there gets `notThere(reply)`, also when it belongs to another company: `docs/reference/companies.md`.
- Every door asks who is there, and is shut for whoever is not signed in. One that is open to all is named with its reason in `src/open-doors.ts`: `docs/reference/signing-in.md`.
- What changes something is done only while the sign-in holds: `own(request)` sees to it. A door never keeps the records it got for later.
- `src/who.ts` holds the keys, the cookies and who is signed in, `src/sign-in-doors.ts` the doors for it. A key, a code and an address go into no log, no fault and no answer.
- `companyOf` and `personOf` of `startServer` are for tests alone. So is `ownerOf`: without it the owner is the first person of the company.
- `src/set-up-doors.ts` and `src/settings-doors.ts`: setting up a company, its settings, and what comes next. `src/invite.ts` is run by hand and makes an invitation. No door of the real app does: `docs/reference/setting-up.md`.
- `src/part-doors.ts`: the places, teams and legal companies, and who belongs where: `docs/reference/places-and-teams.md`.
- `src/places.ts` slows down many from one place. Where somebody comes from is written down nowhere.
- A new door gets its line in `test/doors.ts`. Without it the check is red. `test/guard.test.ts` tries it with real sign-ins.
- A fault goes to `src/faults.ts` and gets a number. Its text goes nowhere, neither into an answer nor into the log: `docs/reference/faults.md`.
- `src/log-keeping.ts` looks after the companies' logs once a day: old lines go, and the marks are checked. **Step 76 takes this over.** `docs/reference/log.md`
- `src/emails.ts` sends what stands on the list, `src/sending.ts` holds the ways of sending, and `src/email-form.ts` the look of every email: `docs/reference/emails.md`.
- `src/log.ts` is the server's own log. It takes short sentences of ours alone. `src/answering.ts` sets Fastify up so that nothing gets past this.
- Something serious is raised in `src/alarms.ts`, and nowhere else.
- A browser that opens any address gets the page, which knows its places. What is unknown under `/api/` stays an error.
- It starts and stays up while the records are away. `src/shaping.ts` runs the changes to the records beside the answering, once they are there.
- `src/changes.ts` prints the list of those changes: `node apps/server/src/changes.ts`, with `DATABASE_URL`.
- It closes cleanly when it is stopped: what was asked is answered first.
- A new setting goes into `src/settings.ts` and into this list.
- Its checks: `node --test "apps/server/test/*.test.ts"`
