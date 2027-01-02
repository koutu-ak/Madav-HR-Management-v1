# Companies, closed off from each other

Many companies share one app, and none ever sees anything of another. PostgreSQL itself holds this, whatever a screen, a rule or a question does wrong.

## How it holds

1. **Every line says whose it is.** Each table has the column `company`. The table `company` has one line for each.
2. **PostgreSQL shows a line only to its company.** Row level security is switched on for every table and forced, so that it also binds the owner of the table.
   Its one rule compares the line with the company that is named now. No company named: nothing is seen, and nothing is written.
3. **The company is named for one transaction**, in `askWithin` (`packages/records/src/companies.ts`), and forgotten at its end. A connection never carries it to the next person.
   After a fault the connection serves on only when PostgreSQL has said that the transaction is over. In doubt it is closed.
4. **The app asks with a role that cannot step around it.** It owns nothing and is no superuser. The server refuses to start with any other, and the records refuse every question for a company.
   How the two roles are made: `docs/reference/records.md`.
5. **What a stranger sees is one answer.** A thing of another company, a thing that never was and an address the app does not have all get the same 404, "This page does not exist".

**The app makes a company only out of an invitation that holds.** A rule on the table `company` binds its role to that: `docs/reference/setting-up.md`.

What belongs to no company is a short list with a reason for each: `NO_COMPANY` in `packages/records/src/closed.ts`. Nothing of a company may stand there, not even a name.

**The first exception** is the table `email_turn`: for each email that waits, its key, the key of its company, and when it is next tried. Nothing else, and a check is red when a column is added.
Without it an email could wait for ever after a new start, because the app's role cannot list the companies. So that role can read which keys of companies have an email waiting. A key cannot be guessed, opens nothing by itself, and says nothing about a company.
**The second exception** is `account_company`: which companies an account may enter, as two keys alone. Without it nobody could be found a company after signing in. PostgreSQL alone writes it, together with the table `entry` of the company, and shows only the lines of the one account that is named for a transaction. What can be found by hand all the same: `docs/reference/signing-in.md`. `session` holds the key of the company somebody has chosen, can only name one that stands there, and is found by the mark of its key alone: `docs/reference/signing-in.md`.
**The third exception** is `company_invitation`: an invitation to set up a company, and the answers of whoever does it. Before the company is made there is none they could belong to. It is seen by who names its mark, or the account that took it up, and never listed. The moment the company is made its answers are emptied, and the key of that company is all it holds: `docs/reference/setting-up.md`.
No door, no page, no fault and no line of the server's log gives a key out, but to who belongs to that company. **A later step asks the coordinator before it makes a fourth exception.**
The key of an account is as good as its name: with it one names the account, and then its address and its companies are there. So no table that can be listed holds one, and the check looks for it as it does for a company's.

## What a new table needs

Copy this, in the change that makes the table. A check runs these very lines, so they are right.

```sql
create table place (
  company uuid not null references company (id),
  id uuid default gen_random_uuid(),
  name text not null,
  primary key (company, id),
  unique (company, name)
);
alter table place enable row level security;
alter table place force row level security;
create policy own_company on place using (company = nullif(current_setting('madav.company', true), '')::uuid);
grant select, insert, update on place to madav_app;

create table team (
  company uuid not null references company (id),
  id uuid default gen_random_uuid(),
  name text not null,
  place uuid,
  primary key (company, id),
  foreign key (company, place) references place (company, id)
);
create index on team (company, place);
alter table team enable row level security;
alter table team force row level security;
create policy own_company on team using (company = nullif(current_setting('madav.company', true), '')::uuid);
grant select, insert, update, delete on team to madav_app;
```

- **A key that points to another line carries the company**, as `(company, place)` does. So a line can never point into another company.
- **Whatever may be there once is there once a company**: `unique (company, name)`. Without the company in it, one would learn that another uses the value.
- **No number that counts on by itself** (`generated always as identity`): all companies would count together. A number people read is counted for each company, in its own column.
- **Only the rights the app needs**, out of `select`, `insert`, `update` and `delete`.
- `made-up.sql` gets lines for the table. The trial fills it as a superuser, whom the rule does not bind.

Then the question goes into `CompanyRecords` in `packages/records/src/companies.ts`:

```ts
addPlace: (name) => within(company, async (ask) => { await ask('insert into place (company, name) values ($1, $2)', [company, name]); }),
```

`within` is the only way to such a table, and one call of it is one transaction: what belongs together goes into one. Wait for every `ask` in it, and ask one question at a time.
The work leaves nothing behind for the next one, which may be another company's. Three walls hold that:

- A question there is a `select`, an `insert`, an `update` or a `delete`, or a `with` made of these. Everything else is refused before it is asked, `select … into` and a lock that outlives the work among it. `pg_advisory_xact_lock` is fine.
- The app's role has no right to make temporary tables.
- When the work ends, PostgreSQL is asked whether it is still the same transaction and company, and what would stay on the connection: a company, a temporary table, a cursor, a lock, a changed setting.
  Anything found is a fault, and the connection is thrown away. A temporary table, a cursor and a setting are found before the work is kept, and then nothing of it is.

**Many lines within one work**, such as an import, need no temporary table. Hand them all over at once, one list for each column, and join them to what is there:

```ts
await ask(`insert into place (company, name) select $1, name from unnest($2::text[]) name on conflict (company, name) do nothing`, [company, names]);
```

What has to be looked at by a person first, or is needed for longer than one work, stands in a table of its own: with its company, closed off as every other, and with the import it belongs to. It is taken out when the import is done.

The company is chosen for each question, with `records.of(company)`. Never keep it for a person: who works for two companies sees one at a time.

**Filling a new column of a table that has lines already**: the role that runs the changes is bound by the rule too, so it would find no line to fill.
The change is refused, with the code 42501, and nothing is lost. The first step that needs this teaches `src/safe.ts` one form more:
`no force row level security`, the filling, and `force row level security`, all three in one change.

## What a new address of the server needs

1. The door takes the company from `own(request)` in `apps/server/src/server.ts`, and from nowhere else. A key in the address says which thing is asked for, never for which company.
2. Nothing there means `return notThere(reply)`. Never another word, and never another status, for what belongs to somebody else.
3. It gets its line in `apps/server/test/doors.ts`, in `TRIES`. A key in the address, such as `:place`, is the thing of that name. Without the line the check is red, by the name of the address.
4. A new kind of thing gets its line in `THINGS` there: how a real one is made in a company, its key, and its marks, which is what only that company has.
   One is made many times, and `word` is another each time, so that a name is never there twice.

```ts
// THINGS
place: {
  make: async (records, { id }, word) => {
    const [made] = await records.directly<{ id: string }>(`insert into place (company, name) values ('${id}', 'Place ${word}') returning id`);
    return { key: made?.id ?? '', marks: [`Place ${word}`] };
  },
},
// TRIES
'GET /api/places': {},
'GET /api/places/:place': {},
'POST /api/teams': { keys: { place: 'place' }, body: ({ place }) => ({ name: 'A team', place }) },
```

The check makes a real thing in the other company and asks for it as a stranger: 404, the same as for one that never was, and nothing in that company has changed.
Then it asks with the same keys as a person of that company. When the door is shut for them too, nothing real was tried, and that is red.

`own` gives the company that the person has chosen who has signed in, and nothing where nobody has. A door is shut for them by itself, before it is asked: `docs/reference/signing-in.md`.
This check says in a heading who asks. `apps/server/test/guard.test.ts` goes through the same doors with people who have really signed in.

## The checks

| Check | What it goes through |
|---|---|
| `packages/records/test/closed.test.ts` | Every table, column, key, rule, right, view and function PostgreSQL knows, by `openings` in `src/closed.ts`. The trial of the changes runs it too |
| `packages/records/test/companies.test.ts` | Asking: two companies at once through a small pool, faults in the middle, no company, a wrong role |
| `apps/server/test/doors.test.ts` | Every address the server really has, as a person of one company with real things of the other. It prints each one |
| `apps/server/test/guard.test.ts` | The same doors with real sign-ins, and as nobody, signed out a moment ago, and without a chosen company |
| `packages/records/test/closing.test.ts` | What a change may say about rules and rights: `docs/reference/records.md` |

## What the rule does not see

- **Emptying a table** (`truncate`) and **making keys** pass every rule. So the app's role has neither right, and the check holds that.
- **A key or a unique rule** is held by PostgreSQL among all lines, also those that nobody sees. That is why both carry the company.
- **A view** asks with the rights of its owner, unless it says `with (security_invoker = true)`. **A function** with `security definer` does so always, and is refused.
- **The superuser** of the records sees everything. Its address is never the app's.
- **Large objects** of PostgreSQL belong to no company, and no rule can close them off. They are not used: files come with their own step. The check is red when one is there.
  Only a superuser could take the right to make them from everybody, which a hosting service does not give. So the front door refuses them in a question for a company.
- **How much there is, and what runs now**: the app's role can read how many lines a table has in all, and the text of the questions its own connections are asking.
  So a value never stands in the text of a question. It is always handed over beside it, as `$1`.
- **An id kept without a key**, inside a text or `jsonb`, is a pointer PostgreSQL cannot hold. Keep a line in a table of its own instead.

## When these come

**Emails** are there: `docs/reference/emails.md`. What one says and to whom it goes stands in the table `email`, closed off as every other. The company of the one who receives it is the company the text was made for.

The others do not exist yet. Each step brings its own part, and its check that tries from the wrong company.

- **Files**: a file lies under its company's key, and a line in a table of the company says that it is there. It is handed out only through a door that has found that line first. No address of a file is open to everybody.
- **Searches**: they run in PostgreSQL, inside `within`. A search elsewhere, or an index of its own, needs the company in every entry and in every question.
- **Figures**: they are added up inside `within`, for one company. A stored figure is a line with its company. None is ever worked out over several.
- **Notes and logs**: what names a person or a company is a line of that company. Who did what is the log: `docs/reference/log.md`. The notes about faults stay without either: `docs/reference/faults.md`.
- **Work that runs by itself**: it does one company after the other, each in a `within` of its own. The app's role cannot list the companies, so step 76 has to say where the list comes from: `docs/reference/emails.md` has a way.
- **Backups**: a backup is taken with a role that sees everything, or it fails: PostgreSQL's own programs switch `row_security` off for this. It holds every company, so nobody but us opens it.
  One company is brought back by its lines alone, never by the whole.
