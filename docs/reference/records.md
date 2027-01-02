# The records, and how their shape changes

The records are the stored information, in PostgreSQL 18. `packages/records` alone touches them.
Their shape, the tables and columns, changes with nearly every step. A change never loses information, and never stops the app.

## The two roles

PostgreSQL is asked with two roles, each with an address of its own among the settings of the app.

| Role | Setting | What it may do |
|---|---|---|
| `madav_app`, or one that belongs to it | `DATABASE_URL` | Read and write the lines it was given, and nothing more. The app asks with it |
| The owner of the tables: the role the hosting service gives with the records | `SHAPE_DATABASE_URL` | Make and change tables. Only the changes run with it |

The app's role owns nothing, is no superuser and cannot step around row level security, so no fault in the app opens one company to another: `docs/reference/companies.md`.
The server looks at this when it starts. With any other role it does not start, and says why. When the records are away it looks as soon as they are back, and ends then.

**With the setting `APP_PASSWORD` the app does all of this by itself**, each time before it starts (`packages/records/src/app-role.ts`): it makes `madav_app` where it is missing, gives it this password where it has another, and takes the right to temporary tables away.
`DATABASE_URL` is left out then, and worked out from `SHAPE_DATABASE_URL`. The trial version does so: `docs/reference/online.md`.

**Without it these two orders are given by hand, once**, before this version starts there for the first time. The owner of the tables stays who it is, and nothing is handed over.
It needs no superuser, only the right to make roles, which a service gives with the records. In this order nothing stands still:

1. With the owner's address, a password of your own, and the name of the database in the place of `postgres`:

   ```sql
   create role madav_app login password 'choose-one';
   revoke temporary on database postgres from public;
   ```
2. In the settings: `SHAPE_DATABASE_URL` gets the address that was in `DATABASE_URL` until now, the owner's. `DATABASE_URL` gets the same one with the name `madav_app` and its password.
3. The new version starts beside the old one, and runs the changes. The old one asks as the owner until it is stopped, and goes on answering. The new one answers when its changes have run: `GET /api/health/records` says "well", and Home shows the greeting.

- `madav_app` has to be there under this name: the changes open the tables for it. Where the service gives the app a role of another name, the owner says `grant madav_app to <its name>`.
- The second order takes away a right the app never needs: a temporary table outlives the work of one company on its connection. Only the owner of the database can give this order.
  Without it the app runs, says so in its log at each start, and still throws every connection away on which something was left.
- Both addresses go straight to PostgreSQL. Some services also give one of a pooler that hands a connection on between two questions: that is not for this app, which looks after its connections itself.
- The owner may be mightier than it needs to be. It asks nothing for a person, so that opens no company. Its address is given to nobody but the app.
- When the app does not start because its role "may make tables", the records are from before PostgreSQL 15: `revoke create on schema public from public`, as the owner.
- `SHAPE_DATABASE_URL` may be missing. Then this copy of the app changes nothing, and names in its log the setting and the changes that wait.

**`npm start` does all of this by itself** (`packages/records/src/trying.ts`): it makes `madav_app`, and `madav_shape` as the owner. Older records there belong to PostgreSQL's superuser, so they are handed over at the start.

## A change

A numbered file in `packages/records/src/changes/`, such as `0002-tone-of-the-greeting.sql`: four digits, a name in small letters, plain SQL.

To make one:

1. Merge `main` first, and take the next free number. No number twice, no gap.
2. Write it. A comment at the top says what it is for. No `begin` and no `commit`: it is kept whole or not at all by itself.
3. Fill what is new in `packages/records/src/made-up.sql`: a made-up line for each table, and something in each column.
   For a new thing the app answers, a line `-- ask: /api/…` there.
4. Try it, as below.

A change that is merged is never edited, renamed or taken away. What was wrong in it is mended by a new one.
Another pull request can merge a change with the same number first. So `main` is merged once more right before the end.

## How they run

At its start the app runs what is missing, beside the answering (`apps/server/src/shaping.ts`). `npm start` does it before it opens.
The trial version runs them before it answers, and does not start when one fails, so that the version before stays: `docs/reference/online.md`.

1. It asks PostgreSQL for one lock. A second copy of the app waits for it, up to a minute, and finds the changes done.
2. It compares the files with the table `shape_changes`: number, name, a mark of the content, and when it ran.
3. It runs each missing change in one transaction, together with its line in that table.

| What happens | What the app does |
|---|---|
| The records are away, or go away in the middle of a change | It stays up, says so on the page, and tries again every 3 seconds. Nothing is kept of a change that was broken off |
| A table is in use for more than 2 seconds | The change gives way, nothing of it is kept, and it is tried again after 30 seconds |
| A change is wrong, or takes more than a minute | Nothing of it is kept, those after it do not run, and its file name stands in the server's log. The app goes on with the old shape. It is tried again only at the next start |
| A change that ran was edited, a number is there twice, or one is missing | Nothing runs, and the file is named in the log |
| The records are newer than the app, because the version before was brought back | No fault. The app runs |

What the app can answer with the shape that is there, it answers. What it cannot, it says as when the records are away.
So new code has to bear the old shape for a while, and the old code the new one.

**The list**: `node apps/server/src/changes.ts` prints each change and when it ran. It reads the records that `DATABASE_URL` names, the role of the app is enough, and it changes nothing.
While `npm start` runs, typing `changes` there prints the same.

## What a change may say

The check lets through these simple forms, each read to its end, and refuses everything else. Names are plain: small letters, digits and `_`.

| Form | With |
|---|---|
| `create table t (…)` | columns with a known type, `not null`, `default`, `unique`, `check`, `references`, `generated`; and rules of its own. A reference may say `on update cascade`, so that it moves along with what it points to, and `on delete` |
| `create index on t (…)`, `drop index i` | `unique` on a new table only, or in a second go |
| `alter table t add column c …` | as above. On a table that is there already, see what is refused below |
| `alter table t alter column c …` | `drop not null`, `drop default`, `set default`, `type` with a wider type |
| `alter table t drop constraint r` | |
| `insert into t (…) values (…)` | `on conflict (…) do nothing` |
| `update t set c = … where c is null` | one column, and nothing more in the condition. A column that is new in the same change needs no condition |
| `alter table t enable row level security`, `alter table t force row level security` | nothing more |
| `create policy p on t using (company = nullif(current_setting('madav.company', true), '')::uuid)` | these words alone. For the table `company` itself, `id` in the place of the first `company`. The tables that show a line only to who names it have their own, in `src/named.ts`, and some of them one more `for delete`, for what has run out |
| `create policy p on company as restrictive for insert to madav_app with check (…)` | the words in `MAKES_COMPANY`, `src/holds.ts`, alone. It narrows what the app may make, and binds its role alone, so the app that still runs is not touched |
| `grant select, insert, update, delete on t to madav_app` | any of these four, for this role alone |
| `create function f() returns trigger language plpgsql as $$ … $$` | a guard: what may stand in it is a short list in `src/guard-programs.ts`. It reads and writes only tables this change makes, may name an account for the transaction (`set_config('madav.account', …, true)`), and may ask for the number of the transaction (`pg_current_xact_id()`). When it is refused, the word is named |
| `create trigger g before insert on t for each row execute function f()` | a table this change makes; also `after`, the other orders, `for each statement`, and `referencing old table as x` |
| `alter table t enable always trigger g` | nothing more |
| `comment on table t is '…'`, `comment on column t.c is '…'` | |

A value is a text, a number, a column of the same line, or one of a few functions that only work something out. No query stands inside.
**A guard on a table that is there already** is refused: it could stop the app that still runs, and lines from before may break it. The first step that needs one, such as step 9 for the history of a record, teaches the check in which case it may come.
A step that needs one form more adds it to `packages/records/src/safe.ts`, with a test, and to this list.

## What is refused, and what to do instead

| Refused | Instead |
|---|---|
| Removing a table or a column | Two safe goes |
| Another name | The name stays, as below |
| A narrower type, or a type written over with `using` | The type stays. What has to be narrower becomes a rule, a `check`, in two safe goes |
| Filling a column that has a limit (`varchar(5)`, `numeric(4,2)`, a narrower number) from other columns | A fixed value is fine. Otherwise a type without a limit, such as `text`, and the limit as a `check` in two safe goes |
| Deleting lines, emptying a table, writing over what stands there | A new column. Only what is still empty may be filled |
| A new rule for older lines: not empty, one of a kind, a check, a line needed in another table. Also on a column worked out from older ones | A rule that comes with a new, empty column or a new table is fine. Otherwise two safe goes |
| A new column that may not be empty and has no `default` | Give it a `default`, or let it be empty |
| Taking away or changing what closes the companies off: the switch, its force, a rule | Nothing. It stays for good, and goes only together with its whole table, in two safe goes |
| Taking away, changing or switching off a guard, the program behind a trigger | Nothing. It stays for good, and goes only together with its whole table |
| Making roles, handing out other rights, views, and functions that are no guard | The role of the app is made outside the changes, as above. The rest is not needed yet |
| Anything that touches `shape_changes`, the app's own list | Nothing. It is the app's alone |
| A sign nobody sees, such as a lone carriage return | Take it out. PostgreSQL can end a comment there |

**A table or a column keeps its name for good.** The name is for the program alone. What people read is the wording in `packages/shared`, and only that is changed.

## The two safe goes

**To remove something** whose information may go for good. An example: `person.nickname`.

1. The first go, merged by itself. The app no longer reads or writes it. A change says so in a line of its own:

   ```
   -- first go: remove person.nickname
   alter table person alter column nickname drop not null;
   ```

   The second line is there only where the column may not be empty: the new app leaves it empty. Several names stand with a comma and a space between them.
2. The second go, in a later pull request. It names the change that began it, and takes the column out of `made-up.sql` too:

   ```
   -- second go: remove person.nickname, begun in 0005
   alter table person drop column nickname;
   ```

**To bring a rule to an older column.** The same, with `rule` in the place of `remove`:

1. The app keeps to the rule in everything it writes, and the change fills what is empty: `-- first go: rule person.phone`.
2. `-- second go: rule person.phone, begun in 0005`, and the rule. Every older column in the rule is named.
   Look first whether a line in the real records breaks it. Such a line stops the change: nothing is lost, but the changes after it wait too.

The first go has to be live everywhere before the second one goes live.

## The trial

`packages/records/src/trial.ts`, with its work in `src/try-changes.ts`. GitHub runs it for every pull request (`.github/workflows/records.yml`), and says at the file why something is refused.
The check `records` is always there, and green only when the trial ran and passed. The trial prints what it tried, and is red when a part of it was not tried.

1. What is merged is still as it was, and the numbers are right.
2. The text of each new change is read (`src/safe.ts`).
3. Every change runs on empty records, with the role that owns the tables. Then the made-up information goes in, and a table or a column that nothing fills is refused.
   A table that does not close the companies off from each other is refused too (`src/closed.ts`).
4. The version on `main` shapes and fills records of its own, and its app runs on them. Each new change runs there.
   The shape and everything that stood there are compared before and after (`src/compare.ts`), the app's own list among it.
5. The app of `main` is asked again, as it runs and once more after a new start. Its answers have to be the same as before.

In a session, with a copy of `main` beside the project:

```
git fetch origin main
git worktree add --detach ../main origin/main
node ../main/tools/setup.mjs
node packages/records/src/trial.ts ../main
```

The limits of the check:

- What belongs to a company is not asked of the app of `main`: nobody is signed in there. That its questions still work is held by the tests alone.
- The app of `main` is only asked, it does not write anything. The app has nothing yet that a page can write.
- Dividing in a column that is filled or worked out stops at a line with 0. The check does not see it, unless a made-up line has one.
