# Signing in, and how a step asks who is there

Somebody types their email address, gets a code of six digits, types it, and is in. There is no password.
Everything a person may do leans on this page. Who changes it reads it to its end first.

## How a step asks who is there

**A door of the server needs nothing.** Every door asks who is there before it does anything, and one that nobody has named is shut for whoever is not signed in. So a forgotten one is shut, and not open.

| You need | You take |
|---|---|
| What belongs to the company of the one who asks | `own(request)` in `apps/server/src/server.ts`, and nothing else |
| Who acts, for the log | `await person(request)` there: their key and their name in that company |
| A door that is open to everybody | A line in `OPEN` in `apps/server/src/open-doors.ts`, with the reason. The reviewer looks at each one |
| To change something | `own(request)` as well. The sign-in has to hold until it is done: see below |
| A door for somebody who has not chosen a company yet | A line in `WITHOUT_COMPANY` there. So far that is choosing one, setting one up, and signing out |
| A door for the first person of a company alone | `ownOfFirst(request)` in `server.ts`: `docs/reference/setting-up.md` |

- A shut door answers 404, as where nothing is: nobody learns from outside which doors there are.
- While the records are away it answers 503 and `{ "state": "away" }`, because nobody can say then who is there. The door was not reached, so **nothing was done**. A page that changes something says that, as the log does (`LogKeepAnswer`).
- Each door gets its line in `apps/server/test/doors.ts`. `test/guard.test.ts` tries all of them as people who have really signed in: of this company, of the other one, signed out a moment ago, without a chosen company, and with a key nobody was given.
- **What changes something is done only while the sign-in holds.** It is looked at when the question begins, once more when all of it is there, and a last time in the transaction of the act itself.
  Signing out at that very moment waits until the act is done, or stops it. Then the answer is 404, nothing was done, and it is no fault. `own(request)` does this by itself for every question that is no GET.
- A question has to be there as a whole after 15 seconds. Otherwise it is cut off.
- **Every question of the page says which company it shows and for whom it was made**, in the headings `madav-company` and `madav-person`. In a second window somebody can go over to another company, or somebody else can sign in. What is then pressed in the first one would be done in the wrong company, or stand in the log under the wrong name.
  So **every door that is not in `OPEN`**, signing out too, refuses it with 409 and `{ "state": "other-company" }` or `{ "state": "other-person" }`. Nothing is done, and the page says so and begins anew with what is there now. A change without the headings is refused too.
  `madav-person` is the key of the person in that company, never that of the account. Whoever has not chosen a company yet has none, and the page sends `who` in its place: a mark that tells one account from another.
  `askServer` in `apps/web/src/ask.ts` does all of this. **No page asks the server in another way.**
- **A screen needs nothing either.** Whoever is not signed in gets the sign-in page in its place, at the same address, and then the screen they wanted. That is `apps/web/src/app.tsx`. A screen for everybody is named there as `isOpen`. An address the app does not have is said to be none, to everybody.
- A screen that is told "not there" makes the page ask who is signed in. So a page that was left open turns into the sign-in page by itself, at the latest after ten seconds.

`companyOf` and `personOf` of `startServer` take the place of the sign-in in tests. No program of ours hands them in.

## Who somebody is

| Table | What it holds | Whose it is |
|---|---|---|
| `account` | An email address | Nobody's. One person can work for several companies. Seen by who names it |
| `entry` | Which account may enter, as which person, under which name, and when that ended | Its company's, closed off as every table |
| `account_company` | The same as two keys alone | Nobody's: the second exception in `docs/reference/companies.md`. Seen by who names the account |
| `session` | Who is signed in: a mark, the account, the key of the chosen company, until when | Nobody's. It is looked up before a company is known. Seen by who names its mark, or the account |
| `known_browser` | In which browsers an account was signed in before, as marks | Nobody's. Seen by who names the mark of the browser |
| `sign_in` | The code a browser has asked for, as a mark | Nobody's. Seen by who names the mark of the browser |
| `email_to_account` | To whom an email goes that waits, such as one with a code | Nobody's. Seen by who names the email |
| `company_invitation` | Who may set up a company: `docs/reference/setting-up.md` | Nobody's. Seen by who names its mark, or the account that took it up |
| `sign_in_tries`, `sign_in_wrong` | What was tried | Nobody's. Of an address they hold a mark alone, and no key of an account |

- **A question of the app that is wrong gives out nobody.** PostgreSQL shows a line of these tables only to who names it, for one transaction, as it does with a company: `packages/records/src/named.ts`.
  Nothing named: no line. What can be found by hand all the same stands under "What the role of the app can find". The rule binds the role of the app and the owner of the tables. What has run out can be taken out without being seen, and nothing else.
  The check of the closed-off tables is red when one of these rules is loosened, when a column is added, and when any other table holds the key of an account and can be listed. With that key one could name all the rest. Nor does any value in a table that can be listed open one of these: a check tries every one.
- **A sign-in begins with a code alone.** PostgreSQL itself compares the mark of the code, and writes a sign-in only in the transaction in which the right one was typed for that account. That uses the code up. Afterwards only the chosen company can change.
- In the list of emails stands `see@email_to_account` in the place of the address. The address goes in the moment the email is over. Only the page of the trial emails keeps it.
- PostgreSQL writes `account_company` by itself, together with the entry, and refuses everybody else. When an entry ends, its line goes, and with it every sign-in to that company, in the same moment. So no question of the app can forget it.
- An account with several companies chooses one after the code, sees that one alone, and can go over to another on the page `/account`. Each time is a line in the log of that company.
- Two ways of typing an address are one account. Every way in brings it into the one form, `plainAddress` in `packages/shared/src/sign-in.ts`, and PostgreSQL refuses any other.

### Letting somebody in, and ending it

`records.of(company).admit(person, address, who)` lets somebody in, and `dismiss(person, who)` marks that they have left, each with its line in the log. The first person of a company cannot be dismissed: they hand that over first (`docs/reference/setting-up.md`).
A step that does more in the same act makes one of its own, with the part `letIn` of `packages/records/src/sign-in.ts`. So it looks, in `CompanyRecords` (a check runs these very lines):

```ts
invite: (who, person, address) => actingIn(naming(within, { address: plainAddress(address) }), company)(
  (how) => (how === 'let-in' ? { kind: 'invited', who, forWhom: person } : undefined),
  async (ask) => {
    const how = await letIn(ask, company, person, address);
    // What belongs to it comes here, such as the email: putEmail(ask, company, email)
    return how;
  },
),
```

- **The act names the address for its transaction**, with `naming`. Without it PostgreSQL refuses the act, and nothing of it is kept.
- It says what came of it, and the step has to look at that:

| Answer | What it means |
|---|---|
| `let-in` | They can sign in from now on |
| `there-already` | The address, or the person, has an entry in this company that holds. Nothing was done |
| `has-left` | It has one here that is over. **Nothing was done, and they get no code.** Whoever comes back gets in by a step of its own, step 35 |

- The three speak of this company alone. That somebody has an account already is never among them.

### A company never learns where else somebody works

HR of one company must not find out that somebody has an account already, or works for another company: not by an answer, a time or a fault. **The step about inviting** holds to this:

1. What `letIn` answers speaks of this company alone. Whether there was an account before is not asked, not shown, and not written into the log.
2. It answers through `atSteps`, as the doors here do, and says the same each time: the invitation is on its way.
3. The email is the same for everybody. What is different for somebody who has an account already, they see themselves, once they have signed in.
4. What may be said is what the company knows by itself: that this address belongs to one of its own people.
5. A wrong address is refused for its form alone (`isEmailAddress`). That nobody is there shows later, as with every email.

## The code

- Six digits from the computer's source of real chance. It holds for ten minutes, opens once, and only the newest one of a browser counts.
- **It belongs to the browser that asked for it.** That browser carries a key of 256 bits. In any other the code is worth nothing, also for somebody who reads the email.
- The records keep a mark made from the code and that key together. Six digits alone are soon tried. Without the key, which the records do not have, not one can be.
- While the email waits to be sent, a few seconds, the code stands in it on the list. There too it opens nothing without the browser's key. Then it is taken out (`docs/reference/emails.md`).
- Trying a code, counting a wrong one and signing in are one transaction, one after the other for each address. So two copies of the app count together, and the same code at the same moment opens once.

## Wrong codes, and how far a stranger gets

After five wrong codes the sign-in waits for 15 minutes, the person is told by email, and the log of each of their companies has a line. Wrong ones count for a day.
What is tried counts in two heaps:

- **A browser the person has signed in with before** counts for itself alone. Nothing a stranger does holds it up. It stays known for 400 days after the last sign-in there.
- **All other browsers** count together for one address. Otherwise a stranger would take a new browser after every fifth guess.

| A stranger who never stops | Guesses in a day | The chance to get in, in a day | In a whole year |
|---|---|---|---|
| at one address | 480: five in every 15 minutes | about 1 in 2,083 | about 16% |
| at all addresses together, however many they know | 960: twenty in every half hour | about 1 in 1,042 that it is anybody at all | about 30% |

That is for somebody who goes on day and night for the whole year. The person gets an email at every wait, so they hear of it on the first day.

**How the second line holds.** Once 20 wrong codes have come from browsers that are not known, in this quarter of an hour and the one before, a right code on such a browser does not open yet: a second code is sent, and both are needed.
Two codes in a row cannot be guessed. Whoever has the emails gets in all the same, with one more minute of work. A known browser never needs a second one.

**Can a stranger lock the right person out?** Not where they have signed in before, and nowhere for good. **But a stranger can hold up a browser that is not known**, such as a new phone, for as long as they go on.
They can keep the sign-in for one address waiting there, or use up its codes: five in 15 minutes go to one address, so that nobody's mailbox is filled. At the latest 15 minutes after the stranger stops it opens again. Nothing has to be unlocked by anybody.

## The same answer for everybody

Nobody can find out here who has an account.

- The words, the form and the headings are the same for an address nobody knows. It gets its lines in `sign_in` and `sign_in_tries` too, can be tried five times, and then waits.
- **The time is the same.** An answer comes after 0.3 seconds, or after twice or three times as long, and never between (`atSteps` in `apps/server/src/sign-in-doors.ts`). A test measures it: 301.8 and 301.8 thousandths of a second for asking, 301.7 and 301.7 for a wrong code. It is red when they are 10 apart.
- An address nobody knows gets no line in any log of a company, and no email. Neither the address, nor a code, nor a key stands in the server's log or in a note about a fault.
- Somebody who has left every company is a stranger again, unless they have taken up an invitation to set one up that holds.

What still shows, or can be disturbed:

- Somebody who tries an address learns when another person is trying the same one just then, because both wait. That says nothing about whether it has an account.
- Somebody who goes on typing wrong codes, also for made-up addresses, can keep it so that a browser that is not known needs two codes. Nobody is locked out by that.

## Staying signed in

- 12 hours, or 30 days on a device the person calls their own. Both are counted from signing in, and do not grow.
- Two cookies, `__Host-madav-session` and `__Host-madav-browser`: no program in a page can read them, the browser sends them to us alone, and over a safe connection alone. Each is a key of 256 bits, and the records keep only its mark.
- Only an app that answers on this very computer, as `npm start` does, goes without the safe connection. Its cookies have other names, so one can never be taken for the other.
- After signing in both keys are new, and a sign-in this browser had before has ended.
- **Who is signed in is asked of the records at every question.** So signing out counts at once, in every copy of the app.
- "Sign out" ends it here. "Sign out everywhere", on `/account`, ends every one of the account, in all companies. When the records do not answer, nothing is ended, and the page says so.

**Nobody else's page acts in somebody's name.** What changes something is refused with 403 when the browser says that it comes from another place, or when our cookies come without saying from where. No other page can show ours inside itself.

## While the records are away

Nobody can sign in or out, and the page says it with the number of the fault. Whoever is signed in stays so, and the page goes on by itself.
The page for us, `/watch`, still opens for somebody this server has seen in the last hour: it is there to say what is wrong, and shows nothing of a company.

## Until there are rights

- `/log`, `/settings` and the list on Home open for the first person of a company alone, `/log` only with its setting. The step about rights puts its rights in the place of `isFirst` in `server.ts`.
- `/watch` opens with its setting for everybody who is signed in.

## What the role of the app can find

Whoever writes SQL by hand with the role of the app is the app, and PostgreSQL cannot tell the two apart. No list of accounts, of their companies or of sign-ins is there for them. But they find:

- **the address of an email that still waits**, through its key in `email_from_us`. So for some seconds to whom a code goes, and as long as no email goes out, to whom all of those go;
- **the people of a company that has an email waiting**: its key stands in `email_turn`, and with it the company can be named. In the trial the keys stay there;
- **the account, the companies and the sign-ins behind an address they know**, and through one of those companies its people. They could also write a code of their own for that address, and sign in with it;
- **an invitation whose email still waits**, through the key in it. They could take it up for any account, and make its one company: `docs/reference/setting-up.md`.

That is accepted, because the same role sends the emails and works for each company. A second role, for sending alone, would end the first two.
Of the keys and the codes themselves nothing stands there, and nobody gets in with what does.

## The limits

- **Whoever reads somebody's mailbox and uses their browser is in.** The second proof, step 3, is for that.
- Many who come at the door at once wait in a line: four at a time ask the records, so that whoever works in the app is not held up. 400 wait, and the next ones are told to try again.
- Changing the address of an account is not there yet.
- What has run out is taken out once an hour by each copy of the app. Step 76, work that runs by itself, takes this over.
- **A question has 15 seconds to arrive.** That is too short for a large file: step 14, the Excel file with the staff, needs a limit of its own at its door.
- Without a way of sending emails (`EMAIL_WAY`) no code arrives, so nobody can sign in. The server's log says at the start that none is set.
- With `trial` as the way everybody who reaches the app can read every code. So the app starts with it only on this computer alone, or as the trial version, behind its lock.
