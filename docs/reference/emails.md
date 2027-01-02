# Emails: how a step sends one, and what holds when sending breaks

An email first stands on a list in the records. It is put there in the same transaction as the act that causes it, and is sent from there beside the answering.
So far emails are trial emails: they stand on a page inside the app, and none goes to a real address (decision 29).

## How a step sends an email

1. **The kind.** A line in `emailKinds` in `packages/shared/src/emails.ts`. It says what is done in doubt, as below.

   ```ts
   'invited': { inDoubt: 'again' },
   ```
2. **What it says.** A function of that name in `letters` there, with its words in `wording.email`. It gives back a subject, a title, lines, and perhaps a code or a link. The look and the plain text come by themselves.
   A code never stands in the subject: that can be read on a locked phone.
3. **Who hears of it** is decided in `packages/rules`. `changeLogKeep` in `src/log.ts` is the example.
4. **The act.** In `packages/records` it puts the email on the list with its own `ask`, so that both are kept or neither. `apps/server` hands the email in, made with `emailOf` in `apps/server/src/emails.ts`:

   ```ts
   invite: (who, email) => act({ kind: 'invited-somebody', who }, async (ask) => {
     await ask('insert into invitation …');
     await putEmail(ask, company, email);
   }),
   ```

It goes out by itself within seconds. Nothing waits for it, and no act fails because a service for emails is down.

- An address is checked where somebody types it, with `isEmailAddress`. The list refuses one that is none, and with it the act.
- The same email that could be put there twice gets an `id` made from what makes it the same. Then it stands there once.
- An email from us that speaks of no company, such as an alarm, goes there with `records.emails.putFromUs`. Nothing of a company may stand in it.

**Was the person reached?** `records.of(company).unreached(addresses)` gives back those that do not exist, and since when. The last email that was sent there decides, so a mended address loses its mark.

## What stands on the list

| Table | What it holds | Whose it is |
|---|---|---|
| `email` | Kind, address, content, when it was asked for, how it is, how often it was tried | Its company's, closed off as every table |
| `email_from_us` | The same | Nobody's. It speaks of the app alone |
| `email_turn` | Three things: the key of the email, the key of its company, when it is next tried | Nobody's: the one exception in `docs/reference/companies.md` |

- PostgreSQL writes the turn by itself, together with the email, and refuses a turn without one.
- **Once an email is over, its content is taken out**, because it can carry a code or a link. To whom, when, of what kind and how it ended stay. In the trial the content stays too, for the page.
- An email is `waiting`, `sent`, `no-such-address`, `given-up` or `in-doubt`.

## How it is sent

`apps/server/src/emails.ts` looks once a second whether an email waits, and has five on their way at most. It asks the records one question after the other, so it never takes more than one connection from the people.

- **One copy of the app at a time.** Who takes an email moves its next time on by a minute, and nobody else gets it until then. Right before it is sent this is looked at once more.
- **It does not go out**: it is tried again after 10 seconds, 30 seconds, 2, 10 and 30 minutes, an hour, and then every two hours. Each time is a fault of the kind `sending-failed`.
  A day after the first try comes the last one. Then it is `given-up`, and that is a fault too. The day begins with the first try, so an app that stood still gives nothing up unseen.
- **A service that hangs** is left after 20 seconds.
- **Switched off**, without a way, nothing is tried, and nothing is given up. Whatever waits goes out once a way is there.

## Never twice

Each email has a key, which the service for emails gets at every try, always with the same content. A service that knows such keys delivers one alone.

The app can die between sending an email and writing that down, and a line can be cut before the answer comes. Then nobody knows whether it went out:

| The way of sending | What is done | What a person sees at worst |
|---|---|---|
| `knowsKeys: true` | It is handed on again with the same key | The email, once |
| `knowsKeys: false`, kind `again` | It is sent again | The email twice. For what must arrive: an alarm, a shorter log |
| `knowsKeys: false`, kind `leave` | It is left alone, is `in-doubt`, and a fault says so | No email. For what would mislead when it comes twice: a test email |

No list of our own can do better: sending and writing it down are two places, and no transaction holds both. So **a service that knows keys is the one to choose**. One keeps them for 24 hours, which fits the day it is tried here.
When the app dies anywhere else, nothing is in doubt. `apps/server/test/killed.test.ts` kills it at nine points, in each of these three cases.
A copy that freezes for longer than a minute right between its last look and the sending could send one that another copy has sent meanwhile. The key holds against that too.

## A way of sending

`apps/server/src/sending.ts` is the one door. A service adds a `Way` to `ways` there, and its name becomes a value of the setting `EMAIL_WAY`. Nothing else of the app changes.

- `send` gives back `taken` or `no-such-address`. It throws `NotTaken` only where it is sure that the email did not go out. After every other fault the email is in doubt.
- What a service says is never written down: it can repeat the address.
- **Refused later**: many services say only afterwards that an address does not exist. The door that hears it hands the key to `refusedLater` of `keepEmails`. To find the email again, the key a service gets carries the key of the company.
- It gets the pictures of an email beside it. In the HTML they stand as `cid:` and their name.
- **Before the first real one is switched on**, whatever still waits from the trial has to go: it would be sent. Also what the trial has kept of the content.

A value that is not known stops the start. Without the setting nothing is sent, and the server's log says so at each start. The app never goes over to another way by itself.

## The page for trial emails

`/trial-emails`, in no menu, with the newest 20. It is there where `EMAIL_WAY` is `trial`, as in `npm start`. Everywhere else its doors answer 404.

**It shows the emails of every company to everybody who can open the app**: in the trial it takes the place of all mailboxes, also of somebody who is not signed in yet. So it is for made-up people alone, and never for the app that real people use.
In the trial nobody lives at `nobody@…`, so that one can see what happens with an address that does not exist.

## The look

`apps/server/src/email-form.ts` makes the plain text and the HTML of every email. Each colour, size and font comes out of the theme's `tokens.json` by this program, and the logo is the theme's file.

- It is built with tables, and the colours stand at each thing itself, as six digits: the older Outlook draws with Word, which knows little more.
- The light face is the one every program shows. Who knows the dark setting, as Apple's Mail does, gets the theme's dark face. Gmail does not, and changes the colours by itself.
- The theme's own fonts cannot travel with an email. Each program takes the next one of the theme's list that it has.
- The logo goes along as a picture beside the email, because Gmail shows none that is written into the HTML. Some programs show it only after a press, so its name stands in its place.
- The last word of the title is in the accent, as everywhere. Nothing that has to be read stands in it alone.

What programs show changes. Before the first real service, each kind is looked at in real programs: that could not be done here.

## Alarms

`startServer` makes an email of each alarm, to the address in `ALARM_EMAIL`. Without the setting there is none, and the log says so at the start.

While the records are away there is no list, and each copy of the app tells the same alarm:

- It goes straight to the service, without the list, and is tried again with the same pauses as long as the app runs, for a day.
- All copies give it the same key, made from its kind, its place and the hour. A service that knows keys delivers one. Another delivers one from each copy.
- When two copies see it on both sides of a full hour, or the records go away in the very moment the alarm is put on the list, two can come. An alarm twice is better than none.
- An app that ends before it got through has lost it. The next start raises it anew when the records are still away.
- In the trial nothing goes past the list, because the page shows what stands there. So the alarm stands there once the records are back.

## Work that runs by itself

Step 76 needs to know for which companies something is to do, and the app's role cannot list them. `email_turn` shows a way: a table of no company with the key of the work, the key of its company and its next time, and nothing else.
PostgreSQL writes the line together with what causes the work. Who takes one moves its time on, and does the work within that company. That would be a second exception, so it asks the coordinator first.

## The limits

- To whom, when and of what kind stays for good. How long it is kept is not decided.
- An email that waits is not taken back when it is no longer needed. What it opens has to run out by itself.
- After a way was missing for long, old emails go out too, such as a code that has run out.
