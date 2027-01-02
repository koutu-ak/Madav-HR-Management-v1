# Setting up a company, its settings, and what comes next

We invite an address. Whoever presses the link signs in with a code, answers three questions, and is in their company, which is empty.
Later, on the owner's word, anybody may sign up (decision 17). Then only the first part of this changes.

## The way in

1. **An invitation** is made by us. Its email carries a link, `/set-up#<key>`: 256 bits of real chance. What stands behind "#" a browser sends to nobody, so the key is in no log of a server.
2. The page asks `POST /api/set-up/invitation` what the key opens: it `holds`, and for which address; it was `used`; or `none`, the same for one that is over, was taken back or never was.
3. The person asks for a code **with the invitation** (`docs/reference/signing-in.md`). Where it holds and is for that address, the address gets an account, or the one it has, and that account takes the invitation up. For every other address the answer and its time are the same.
4. From then on the account is enough: on any device, without the link, a code leads to the first question without an answer. Whoever has no company yet sees the questions at every address of the app.
5. The answer to the last question makes the company.

Who has a company already and is invited once more is led to the one they have, and can set up another one from there.

## The invitation

The table `company_invitation`, the third exception in `docs/reference/companies.md`.

| What holds | Who holds it |
|---|---|
| Only the owner of the tables makes one. The role of the app has no right to it, so no question of the app does | PostgreSQL |
| It holds 14 days from now, by the clock. Nobody makes it longer, gives it to somebody else, or opens one that is over | The guards `invitation_begins` and `invitation_stays` |
| Its mark alone stands there. A line is seen by who names that mark, or the account that took it up, and by nobody else | `src/holds.ts`, with the check of the closed-off tables |
| The role of the app makes a company only out of one that holds, for the account that took it up, and only under the key that stands in it. So one invitation makes one company, whoever presses twice | The rule `by_invitation` on the table `company` |
| The answers are emptied when the company is made and when the invitation is taken back. One that has run out is taken out whole, once an hour | The same guard, and `clean` in `src/sign-in.ts` |

While its email waits to be sent, the key stands in it, on the list the role of the app can read. In the app the key alone makes no company: a code from that mailbox is needed too.
Whoever writes SQL by hand with the role of the app is the app: with the key from such an email they can take the invitation up, for any account they name, and make its one company. That is accepted, as the rest is that such a person can find: `docs/reference/signing-in.md`.

### Inviting a company

- **In the trial version** the page `/trial` makes one. The email stands on `/trial-emails`.
- **In the real app there is no page and no door for it.** Somebody of us runs a program, with the address of the role that owns the tables in `SHAPE_DATABASE_URL`:

  ```
  node apps/server/src/invite.ts somebody@example.com https://app.example.com
  node apps/server/src/invite.ts back "https://app.example.com/set-up#…"
  ```

  It prints the link this one time. It is needed to take the invitation back, and as long as no real emails are sent (decision 29) it is the only way to hand it over. It is a secret of that person: it goes into no chat and no file.

## Made whole, or not at all

`make` in `packages/records/src/set-up.ts` is one transaction within the new company: the company, the entry of the first person, its main legal company, its settings, two lines in the log, the end of the invitation, and the sign-in, which is in the company then.
It waits at the invitation. Whoever comes second, in a second tab or another copy of the app, finds it used, and is led to the company. When anything fails, nothing of it is there, the answers are, and the same press does it again. When the answer to a question is lost on its way, the page asks what was kept, and goes on from there.

The first person's name is what stands before the "@" of their address, because agreed are three questions. They change it on the page of the settings, and the list asks for it. The employee record, step 8, takes that over.

## What follows from the country

`packages/rules/src/countries.ts` works it out: the currency, how a day and a number are written, and the time zone. **No country is named in our program, and nothing of this is typed by hand.**

- Names, time zones and forms come from Node.js itself. The form is that of the language most people read there.
- Which currency a country has stands in the package `cldr-core`, from Unicode, under the free licence Unicode-3.0, which lies beside it. A newer version brings what has changed.
- A country with several time zones asks for one. For a few places nobody has said which they have: then any can be chosen.
- A form for days is a pattern, `dd.MM.yyyy`, and one for numbers is the same number each time, `1.234.567,89`. `dayIn`, `clockIn` and `numberIn` in `packages/shared` write with them. **A step that shows a day or a number of a company uses these**, with its settings. The log and the emails do not yet.

## Several legal companies

One company that uses the app can hold several legal ones (decision 16). The table `legal_company` has a line for each, with its country and all that follows. One of them is the `main` one. As long as there is one alone, nobody is asked anything about it.
**The name of a company is that of its main legal company**: `readCompany` gives it. In the table `company` stands the name it was made with, and it is read only where there is no legal company.

The first person adds more on the page `/legal-companies`, reached from the settings. From then on each person belongs to one of them. PostgreSQL lets only one be `main`. How a person's legal company is asked for, and what happens when one closes: `docs/reference/places-and-teams.md`.
The settings of this page are those of the main one. Given the name of another one, the page asks whether it is meant, as `/legal-companies` does. Those of another one follow from its country, and no page changes them yet.

## The first person

Until there are rights, the first person of a company alone sees its log, its settings and its list, in the real app too. The log still needs its setting `LOG_PAGE`. In `apps/server/src/server.ts` a door asks `ownOfFirst(request)`: nothing is there for everybody else.
**The step about rights puts its rights in the place of `isFirst` there.**

- It is one line in `company_setting`, which can never be empty and points to one of the company's own people.
- `handOver` gives it to somebody whose entry holds. `dismiss` refuses to end the entry of the first person, who has to hand over first. Both hold the same line while they work, so nobody is left without one, whoever presses at the same moment.
- They hear by email when the log is kept for a shorter time.

`admit` and `dismiss` of `records.of(company)` let somebody in and end that, each with its line in the log. `letIn` and `endEntry` there do it without one, for older checks alone, and no program of ours may ask them.

## How a step adds a setting

1. Its name goes into `companySettings` in `packages/shared/src/set-up.ts`, its words into `wording.settings.setting`, and its form into `settingSentOf` there. It is a kind of change in the log by that alone: the line names the setting, and never its value.
2. A new column of `company_setting`, or of `legal_company` where it can differ by country, with a change of its own and a line in `made-up.sql`.
3. It is read in `readSettings` and written in `changeSetting`, `packages/records/src/settings.ts`.
4. What can be chosen is looked at in `changeFrom`, `packages/rules/src/set-up.ts`.
5. Its field goes into `SettingsView`, `apps/web/src/settings.tsx`. Each setting is saved by itself.

## How a step adds to what comes next

The list stands on Home, for the first person. Each thing goes when it is done or put away, and can be brought back.
Home waits for it, so that nothing moves once it stands there, and no longer than a second.

- **A thing that is there and gets built**: its address goes into `WHERE` in `apps/web/src/next-where.ts`. Until then it says that it comes later, and has no press. The act that does it says so, in its own transaction, as `putPart` in `src/parts.ts` does for the places and teams:

  ```ts
  bringIn: (who, people) => act({ kind: 'staff-brought-in', who }, async (ask) => {
    await putPeople(ask, company, people);
    await nextDone(ask, company, 'people');
  }),
  ```
- **A new thing**: a name in `nextThings`, `packages/shared/src/set-up.ts`, in its place in the order, and its words in `wording.next`. One that was used once keeps its name for good.

## Many from one place

Whoever comes with an invitation, to look at it or to ask for a code, is counted by the place they come from: 20 at once, then one every ten seconds (`apps/server/src/places.ts`). They are told how long to wait. Signing in without an invitation has limits of its own.

- A place is the address the question comes from. Of the newer, long addresses the first half counts, because one line has all of the second.
- Behind a hosting service every question comes from its front door, which writes the true address into a heading, behind whatever stood there. The setting `FRONT_DOORS` says how many such doors there are, and the app counts from the end. So what somebody makes up stands in front, and is not looked at. **With too high a number it would be**, and with too low a one many people are one place. In the trial version `/watch` says whether the number fits.
- Each place is counted by itself, in this copy of the app alone. Nothing of it is written down.

## The made-up companies

`npm start` and the trial version make theirs in this very way (`makeMadeUp` in `packages/records/src/made-up.ts`). Two things differ: their keys are always the same, and their log begins empty, because older checks count its lines.
`companies()` and `people()` of `startTryingRecords` still put them in bare, for tests alone: many older ones need a company without people.

## The limits

- **Whoever reads somebody's mailbox can take the invitation in it**, as with every sign-in.
- Whoever has the link sees the address it was sent to.
- The page says to ask one's contact at Madav. An address for that is named before real companies come in.
- Whoever writes SQL by hand with the role of the app and knows an address can find its invitation through its account, once it is taken up: `docs/reference/signing-in.md`, "What the role of the app can find".
- Inviting one's own staff is step 65, and paying is not decided.
