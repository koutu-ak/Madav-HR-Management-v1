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
| A door for somebody who has not chosen a company yet | A line in `WITHOUT_COMPANY` there. So far that is choosing one, and signing out |

- A shut door answers 404, as where nothing is: nobody learns from outside which doors there are.
- While the records are away it answers 503 and `{ "state": "away" }`, because nobody can say then who is there. The door was not reached, so **nothing was done**. A page that changes something says that, as the log does (`LogKeepAnswer`).
- Each door gets its line in `apps/server/test/doors.ts`. `test/guard.test.ts` tries all of them as people who have really signed in: of this company, of the other one, signed out a moment ago, without a chosen company, and with a key nobody was given.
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
| `known_browser` | In which browsers an account was signed in before, as marks | Nobody's |
| `sign_in`, `sign_in_tries`, `sign_in_wrong` | The codes that hold, as marks, and what was tried | Nobody's. Of an address they hold a mark alone |

- **Nobody can list who has an account, where they work, or who is signed in.** PostgreSQL shows a line of these three tables only to who names it, for one transaction, as it does with a company: `packages/records/src/named.ts`.
  Nothing named: no line. That binds the role of the app and the owner of the tables. The check of the closed-off tables is red when one of these rules is loosened, or a column is added.
- **Letting somebody in** is `letIn` in `packages/records/src/sign-in.ts`, and that they have left is `endEntry`. Neither writes a line into the log yet: the step about inviting and the step about leaving make acts of them (`docs/reference/log.md`).
- PostgreSQL writes `account_company` by itself, together with the entry, and refuses everybody else. When an entry ends, its line goes, and with it every sign-in to that company, in the same moment. So no question of the app can forget it.
- An account with several companies chooses one after the code, sees that one alone, and can go over to another on the page `/account`. Each time is a line in the log of that company.
- Two ways of typing an address are one account: `plainAddress` in `packages/shared/src/sign-in.ts`.

### A company never learns where else somebody works

HR of one company must not find out that somebody has an account already, or works for another company: not by an answer, a time or a fault. **The step about inviting** holds to this:

1. It gives `letIn` the address, and nothing comes back. Whether there was an account before is not asked, not shown, and not written into the log.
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

| A stranger who never stops | Guesses in a day | The chance to get in, in a day |
|---|---|---|
| at one address | 480: five in every 15 minutes | 1 in about 2,000 |
| at all addresses together, however many they know | 960: twenty in every half hour | 1 in about 1,000 that it is anybody at all |

**How the second line holds.** Once 20 wrong codes have come from browsers that are not known, in this quarter of an hour and the one before, a right code on such a browser does not open yet: a second code is sent, and both are needed.
Two codes in a row cannot be guessed. Whoever has the emails gets in all the same, with one more minute of work. A known browser never needs a second one.

**Can a stranger lock the right person out?** Not where they have signed in before, and nowhere for good.
On a browser that is not known, a stranger who goes on all day can keep the sign-in for one address waiting, or use up its codes: five in 15 minutes go to one address, so that nobody's mailbox is filled. At the latest 15 minutes after the stranger stops it opens again. Nothing has to be unlocked by anybody.

## The same answer for everybody

Nobody can find out here who has an account.

- The words, the form and the headings are the same for an address nobody knows. It gets its lines in `sign_in` and `sign_in_tries` too, can be tried five times, and then waits.
- **The time is the same.** An answer comes after 0.3 seconds, or after twice or three times as long, and never between (`atSteps` in `apps/server/src/sign-in-doors.ts`). A test measures it: 301.8 and 301.8 thousandths of a second for asking, 301.7 and 301.7 for a wrong code. It is red when they are 10 apart.
- An address nobody knows gets no line in any log of a company, and no email. Neither the address, nor a code, nor a key stands in the server's log or in a note about a fault.
- Somebody who has left every company is a stranger again.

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

- `/log` opens for the first person of a made-up company alone, and only with its setting. In the real app nobody sees it. The step about rights puts the right in the place of `seesLog` in `server.ts`.
- `/watch` opens with its setting for everybody who is signed in.

## The limits

- **Whoever reads somebody's mailbox and uses their browser is in.** The second proof, step 3, is for that.
- Many who come at the door at once wait in a line: four at a time ask the records, so that whoever works in the app is not held up. 400 wait, and the next ones are told to try again.
- Changing the address of an account is not there yet.
- What has run out is taken out once an hour by each copy of the app. Step 76, work that runs by itself, takes this over. Sign-ins that have run out open nothing, but nobody can list them either: those of an account go when it signs in again.
- Without a way of sending emails (`EMAIL_WAY`) no code arrives, so nobody can sign in. The server's log says at the start that none is set.
