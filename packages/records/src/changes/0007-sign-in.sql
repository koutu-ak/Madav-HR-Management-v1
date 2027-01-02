-- Signing in with a code by email: docs/reference/signing-in.md. Who somebody is, which companies they may enter, and who is signed in.
-- Of a key or a code only a mark is kept, and none of them gives the key or the code away.
-- PostgreSQL shows who has an account, where they work and who is signed in only to who names them, for one transaction. What the role of the app can find out all the same: docs/reference/signing-in.md.

-- Somebody who can sign in. It belongs to no company, because one person may work for several. An address has one form, so that two ways of typing it are one account.
create table account (
  id uuid primary key default gen_random_uuid(),
  address text not null unique check (address like '%_@_%' and address !~ '[[:space:][:cntrl:]<>,;]' and length(address) <= 254) check (address = lower(normalize(address)))
);
alter table account enable row level security;
alter table account force row level security;
create policy named on account using (id = nullif(current_setting('madav.account', true), '')::uuid or address = nullif(current_setting('madav.address', true), ''));
grant select, insert on account to madav_app;

-- Which accounts may enter a company, and as which of its people. This belongs to the company. With a time in "ended" the entry is over: that person has left.
create table entry (
  company uuid not null references company (id),
  person uuid default gen_random_uuid(),
  account uuid not null references account (id),
  name text not null check (length(trim(name)) between 1 and 200),
  ended timestamptz,
  primary key (company, person),
  unique (company, account)
);
alter table entry enable row level security;
alter table entry force row level security;
create policy own_company on entry using (company = nullif(current_setting('madav.company', true), '')::uuid);
grant select, insert, update on entry to madav_app;

-- The same as two keys alone, for the moment in which the app knows the account and no company yet. PostgreSQL writes it together with the entry, and nobody else does.
create table account_company (
  account uuid not null references account (id),
  company uuid not null,
  primary key (account, company)
);
alter table account_company enable row level security;
alter table account_company force row level security;
create policy named on account_company using (account = nullif(current_setting('madav.account', true), '')::uuid);
grant select, insert, delete on account_company to madav_app;

-- Who is signed in, by the mark of the key their browser carries. Without a company they have several, and have not chosen yet.
-- When the entry to that company ends, every sign-in to it goes in the same moment.
create table session (
  mark bytea primary key check (length(mark) = 32),
  account uuid not null references account (id),
  company uuid,
  began timestamptz not null default now(),
  until timestamptz not null,
  foreign key (account, company) references account_company (account, company) on delete cascade
);
create index on session (account, company);
create index on session (until);
alter table session enable row level security;
alter table session force row level security;
create policy named on session using (account = nullif(current_setting('madav.account', true), '')::uuid or mark = decode(nullif(current_setting('madav.session', true), ''), 'hex'));
create policy run_out on session for delete using (until < now());
grant select, insert, update, delete on session to madav_app;

-- The browsers in which an account was signed in before, by the mark of a key of theirs. What strangers try counts apart from them.
create table known_browser (
  mark bytea not null check (length(mark) = 32),
  account uuid not null references account (id),
  since timestamptz not null default now(),
  primary key (mark, account)
);
alter table known_browser enable row level security;
alter table known_browser force row level security;
create policy named on known_browser using (mark = decode(nullif(current_setting('madav.browser', true), ''), 'hex') or mark = decode(nullif(current_setting('madav.new_browser', true), ''), 'hex'));
create policy run_out on known_browser for delete using (since < now() - interval '400 days');
grant select, insert, delete on known_browser to madav_app;

-- The newest code of each browser that asked for one. An address nobody has an account for gets its line too, so that nothing tells the two apart.
-- Of the address only a mark stands here. "known": the account was signed in with this browser before. "second": it is the second code of one sign-in.
-- "used": the transaction in which the right code was typed. PostgreSQL writes it, and lets a sign-in begin in that one alone.
create table sign_in (
  browser bytea primary key check (length(browser) = 32),
  address bytea not null check (length(address) = 32),
  account uuid references account (id),
  code bytea not null check (length(code) = 32),
  known boolean not null,
  second boolean not null default false,
  asked timestamptz not null default now(),
  used text
);
create index on sign_in (asked);
alter table sign_in enable row level security;
alter table sign_in force row level security;
create policy named on sign_in using (browser = decode(nullif(current_setting('madav.browser', true), ''), 'hex'));
create policy run_out on sign_in for delete using (asked < now() - interval '10 minutes');
grant select, insert, update, delete on sign_in to madav_app;

-- What was tried for an address: by one browser that is known for it, or, with an empty "browser", by all others together.
-- This table can be listed. So nothing in it opens another one: "browser" is made of both marks, and is not the mark the browser is found by.
create table sign_in_tries (
  address bytea not null check (length(address) = 32),
  browser bytea not null check (length(browser) in (0, 32)),
  wrong integer not null default 0,
  wrong_since timestamptz not null default now(),
  codes integer not null default 0,
  codes_since timestamptz not null default now(),
  waits_until timestamptz,
  primary key (address, browser)
);
grant select, insert, update, delete on sign_in_tries to madav_app;

-- How many wrong codes came from browsers that are not known, for all addresses together, in each quarter of an hour.
create table sign_in_wrong (
  quarter timestamptz primary key,
  wrong integer not null
);
grant select, insert, update, delete on sign_in_wrong to madav_app;

-- To whom an email goes that speaks to somebody who has an account, such as the one with a code. In the list of emails stands only that it is here.
-- It is found by the key of the email, and goes as soon as the email is over. In the trial it stays, for the page.
create table email_to_account (
  id uuid primary key,
  address text not null check (address like '%_@_%' and address !~ '[[:space:][:cntrl:]<>,;]' and length(address) <= 254)
);
alter table email_to_account enable row level security;
alter table email_to_account force row level security;
create policy named on email_to_account using (id = nullif(current_setting('madav.email', true), '')::uuid);
grant select, insert, delete on email_to_account to madav_app;

-- Whoever types the right code writes its mark into "used", and gets the number of the transaction for it. Anything else there is nothing.
create function sign_in_uses() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.used := null;
  elsif new.used = encode(old.code, 'hex') and new.code = old.code and new.browser = old.browser and new.account = old.account and old.asked > clock_timestamp() - make_interval(mins => 10) then
    new.used := pg_current_xact_id()::text;
  else
    new.used := null;
  end if;
  return new;
end $$;
-- A sign-in begins with a code for that account that was used in the same transaction, and uses it up. So nobody writes one without a code, and a code begins one alone.
create function session_begins() returns trigger language plpgsql as $$
begin
  delete from public.sign_in where account = new.account and used = pg_current_xact_id()::text;
  if not found then
    raise exception 'A sign-in begins only with a code that is used up for it.' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;
-- Only the company that was chosen changes. Whose it is and until when it holds stays as it began.
create function session_stays() returns trigger language plpgsql as $$
begin
  if new.mark <> old.mark or new.account <> old.account or new.began <> old.began or new.until <> old.until then
    raise exception 'A sign-in stays with its account, and ends when it was to end.' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;
create function entry_stays() returns trigger language plpgsql as $$
begin
  if new.company <> old.company or new.person <> old.person or new.account <> old.account then
    raise exception 'An entry stays with its person and its account.' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;
-- It names the account itself. Otherwise whoever forgets to would end an entry, and the way in would stay.
create function entry_opens() returns trigger language plpgsql as $$
declare
  was text := current_setting('madav.account', true);
  named text;
begin
  if tg_op <> 'INSERT' then
    named := set_config('madav.account', old.account::text, true);
    delete from public.account_company where account = old.account and company = old.company and (tg_op = 'DELETE' or new.ended is not null);
  end if;
  if tg_op <> 'DELETE' then
    named := set_config('madav.account', new.account::text, true);
    insert into public.account_company (account, company) select new.account, new.company where new.ended is null on conflict do nothing;
  end if;
  named := set_config('madav.account', coalesce(was, ''), true);
  return null;
end $$;
create function account_company_by_itself() returns trigger language plpgsql as $$
begin
  if pg_trigger_depth() < 2 then
    raise exception 'Only an entry itself writes this.' using errcode = 'insufficient_privilege';
  end if;
  return null;
end $$;
create trigger uses before insert or update on sign_in for each row execute function sign_in_uses();
create trigger begins before insert on session for each row execute function session_begins();
create trigger stays before update on session for each row execute function session_stays();
create trigger stays before update on entry for each row execute function entry_stays();
create trigger opens after insert or update or delete on entry for each row execute function entry_opens();
create trigger by_itself before insert or update or delete on account_company for each statement execute function account_company_by_itself();
