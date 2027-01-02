# The trial version, and where it runs

The owner tries every step at one link that stays the same. It runs at Render, in the owner's own account, with made-up people alone.
The same on a computer of one's own: `npm start -- trial`.

## What stands there

`apps/server/render.yaml` is the whole of it: one program and one PostgreSQL 18, in the same region, with the price beside each. Render reads it again at every change on `main`.

| Setting | What it is | Who gives it |
|---|---|---|
| `TRIAL` | `on` makes this the trial version | the file |
| `TRIAL_PEOPLE` | who may open it: `name: password, name: password` | the owner, in Render's own form |
| `SHAPE_DATABASE_URL` | the address of the records, with the role that owns the tables | Render |
| `APP_PASSWORD` | the password of the role the app asks with | Render makes it up |
| `FRONT_DOORS` | how many doors of the hosting service stand before the app: `docs/reference/setting-up.md`, "Many from one place" | the file |
| `RENDER_GIT_COMMIT` | which commit was built. Elsewhere it is called `COMMIT` | Render, by itself |
| `PAGE_FOLDER`, `HOST`, `PORT`, `NODE_VERSION` | where the built page is, where it answers, and with which Node.js | the file |

Nothing in the app knows Render but that one name. To move to another place, give these settings there, build with `node apps/server/src/build.ts` and start `node apps/server/src/main.ts`.

## How a new version gets there

1. A pull request is merged. Render waits until every check of that commit on `main` is green. With a red one, or none at all, it takes nothing.
2. It installs, and builds the page in its real form, whatever `NODE_ENV` says.
3. It starts the new version beside the old one. Before that one answers it makes the role of the app (`packages/records/src/app-role.ts`), looks whether these records are right for it, runs the changes to the records, and puts the made-up companies and people in where they are not.
4. Render asks `GET /api/health`. At the first good answer people get the new version, and the old one is told to stop: it answers what it was asked, and ends.
5. On GitHub the workflow `arrival` asks the link for its version, `GET /api/version`. It is red when the commit is not there 15 minutes after the merge.

| What goes wrong | What happens |
|---|---|
| The building fails, or the program ends before it answers | The old version stays. `arrival` is red |
| The role cannot be made, or the records are not those of a trial | The program ends before it answers, and says why in its log. The old one stays |
| A change to the records is refused, or breaks off | Nothing of that change is kept. The program ends before it answers, and names the change in its log. The old version stays, and `arrival` is red |
| A table the change needs is in use | It is tried five times, 3 seconds apart. Then it is as above |
| The records are away | The new version gets through all the same, because it may be the one that mends it. It makes the role, and runs the changes, as soon as they are back. A change that fails only then leaves it running with the old shape, and its log and `/watch` say so |
| Two merges, one right after the other | Render may leave out the first. `arrival` is green for both as soon as the second runs, because that one holds the first |

**Nothing that waits for Render may be a check on a commit of `main`**: Render waits for all of them, so both would wait for ever. That is why `arrival` runs when a pull request is closed, and belongs to that one.

**No run of a check is ever broken off by a newer push.** A check belongs to a commit, and not to a branch. A branch that is moved forward to the newest commit of `main` and pushed puts its checks on that very commit.
Another push to the branch right after used to break them off, and a check that was broken off counts as red: Render would not have taken that version. So no workflow has a `concurrency`, and a test holds it. The machines are free.

`arrival` takes the link from `CLAUDE.md`, "The link where the owner tries the app". Without one it says so and is green.

## Making the place, and who does what

The owner does it in person: an account at Render, the payment, and the names and passwords. None of these ever comes to a session.

1. At Render: **New**, **Blueprint**, this repository, the branch `main`, and the Blueprint Path `apps/server/render.yaml`. Render asks for `TRIAL_PEOPLE` this one time. Later it is changed under **Environment**.
2. The link is written into `CLAUDE.md`, "The link where the owner tries the app". From then on `arrival` asks it.
3. To end it, the Blueprint is disconnected first: otherwise Render makes again what is deleted. Then the program and the records are deleted. Suspending is not enough, the records can go on costing.

## Back one version

The owner presses Render's own **Rollback**. Render keeps the last five builds besides the one that runs.

- It brings the program back, and not the records. That does no harm, because each version runs on records a newer one has changed: the trial of the changes holds it (`docs/reference/records.md`).
- Render then takes no new version until somebody switches that on again. Until then `arrival` is red after every merge.
- What the owner has typed into a setting stays as it is now.

## The one setting

`TRIAL` tells the trial version from the real app. **Without it none of this is there**: no lock, no line, no page `/trial`, no door for it, no day that moves. With it `/watch`, `/log` and `/trial-emails` are open as well, and every email stays inside the app (`docs/reference/emails.md`).
`TRIAL` alone decides that: `EMAIL_WAY` is not needed beside it, and with any way but `trial` there the app does not start.

- The server puts a mark into the page it hands out. The page of the real app has none, so it never even asks.
- **The trial version never opens the records of real people.** The table `trial_version` has one line, which says that these records are a trial. Where it is missing and a company stands there, the app does not start.
  The line is written only while no company has ever been there.
- With `TRIAL_PEOPLE` and without `TRIAL` the app does not start. Otherwise a setting that got lost would leave the door open.

## The lock

`apps/server/src/lock.ts` stands in front of the whole server, so a door that is added later is behind it by itself. The browser asks for the name and the password.

- Open to anybody are `GET /api/health` and `GET /api/version` alone. They say that the app runs, and which commit.
- Without `TRIAL_PEOPLE` nobody gets in.
- Wrong tries are counted for all together, because an address can be made up. Ten are looked at right away, then one more every 6 seconds. What comes faster is not looked at, also when it is right: otherwise trying many at once would find the password.
- A browser that was let in carries a mark for 30 days. With it the right password is always looked at, so nobody can lock the owner out by trying.

**It stays, although there is a sign-in now.** The page of the trial emails shows the codes of everybody, also to who is not signed in: it stands in for all mailboxes. So whoever gets to that page can be anybody here, and the lock is what keeps strangers from it.
It can go once codes reach people by real emails, and that page is gone: `lock.ts` with its test, `inFront` in `answering.ts`, `TRIAL_PEOPLE` in `settings.ts` and in the file for Render, and its words.

## Being somebody there

One signs in, as in the real app, with the address of somebody made up. `/trial` says who there is, and leads to the sign-in with the address filled in. The code stands on `/trial-emails`.
Amina, Bo and Eli work for Paper Lantern Bakery, and Chen, Dita and Eli for Seven Kites Travel. Eli has one address, and chooses. The log opens for Amina and for Chen, the first person of each: `docs/reference/signing-in.md`.
A new company is invited on `/trial` as well: `docs/reference/setting-up.md`.

## Which day it is

The app has one place for it. In the trial version the day can be moved forward, up to ten years, and back to today. It counts for everybody there.

| Where | How a step asks |
|---|---|
| Inside a question to the records | `timeIn(trial)` in `packages/records/src/trial-version.ts`, in the place of `now()` |
| In the server, for a rule | `await records.day()`, which gives `now`. The rule gets it handed in, and never looks at the clock itself |

**What a person reads as a date follows the day. What measures a real pause, and when something was written down, goes by the clock.**

| Follows the day that was moved | Goes by the clock |
|---|---|
| The end of a trial period, a birthday, a paper that runs out | When a line was written, in the log or in a history |
| From when a change of a job or of pay counts | When an email is tried again, and how often |
| How long the log is kept, as the page says it | How long a code, a sign-in or an invitation holds, and wrong tries |
| A reminder that is due on a day | A lock, an alarm, a note about a fault, a limit on waiting |

A test of `packages/records` names each place there that asks the clock itself, with its reason.

The real app cannot move it:

- its questions say `now()`, and do not look at the table at all;
- the role of the app may read the table and never write it. The day is moved with the owner's address, and only the trial version opens that (`openTrialVersion`);
- there is no door for it.

What was there before this step:

- **Follows**: what the page of the log says about how long it is kept, and from when a shorter time counts.
- **Does not follow**: the time of a line in the log, its marks, and taking old lines out. PostgreSQL's own guards hold these to the clock, and a line that went would not come back with the day.
  So after moving the day the page can say "6 months" while older lines still stand there.
- **Does not follow**: the notes about faults and the alarms. They are about the app, and not about a day in a company.

## What is not proven

Nobody has seen it run at Render yet: that takes the owner's account. A test builds and starts it exactly as the file says, with an owner of the records who is no superuser (`apps/server/test/online.test.ts`). Open until the first time there:

- whether Render takes the file as it is, and the Node.js version it names;
- whether the role Render gives may make roles and owns the database. When it may not, the first version does not start, and its log says so;
- how long a new version takes, from the merge to the link;
- that two doors stand before the app there (`FRONT_DOORS`). Render says only that the address is in the heading, and people who use it have counted two. With the wrong number the limit for one place is no limit, or one for all. **At the first start, open `/watch` there**, after a few pages: it says what the setting is, through how many doors the last 50 questions came, and whether the two fit. It names no address. Is it another number, that one goes into `apps/server/render.yaml`.
