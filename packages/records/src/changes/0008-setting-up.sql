-- Setting up a company by an invitation from us: docs/reference/setting-up.md.

-- An invitation. Its key goes out by email alone, and only its mark stands here. The role of the app has no right to make one.
-- "company" is the key the company will have, so one invitation makes one company, whoever presses twice. "account" is there once somebody has asked for a code with it.
-- The answers stand here until the company is made, because before that there is no company they could belong to. Then PostgreSQL empties them, and also when it is taken back. One that has run out goes whole.
create table company_invitation (
  mark bytea primary key check (length(mark) = 32),
  address text not null check (address like '%_@_%' and address !~ '[[:space:][:cntrl:]<>,;]' and length(address) <= 254) check (address = lower(normalize(address))),
  company uuid not null unique default gen_random_uuid(),
  made timestamptz not null,
  until timestamptz not null,
  account uuid references account (id),
  name text check (length(trim(name)) between 1 and 200),
  country text check (country ~ '^[A-Z]{2}$'),
  zone text check (length(zone) between 1 and 100),
  size text check (length(size) between 1 and 20),
  used timestamptz,
  taken_back timestamptz
);
create index on company_invitation (account);
create index on company_invitation (until);
alter table company_invitation enable row level security;
alter table company_invitation force row level security;
create policy named on company_invitation using (mark = decode(nullif(current_setting('madav.invitation', true), ''), 'hex') or account = nullif(current_setting('madav.account', true), '')::uuid);
create policy run_out on company_invitation for delete using (until < now());
grant select, update, delete on company_invitation to madav_app;

-- It always holds 14 days from now, and begins with nothing in it.
create function invitation_begins() returns trigger language plpgsql as $$
begin
  new.made := clock_timestamp();
  new.until := new.made + make_interval(days => 14);
  new.account := null;
  new.used := null;
  new.taken_back := null;
  return new;
end $$;
-- It changes only while it holds. Whose it is stays, and for how long. Used up or taken back, it is over for good.
create function invitation_stays() returns trigger language plpgsql as $$
begin
  if new.mark <> old.mark or new.address <> old.address or new.company <> old.company or new.made <> old.made or new.until <> old.until or (old.account is not null and new.account is distinct from old.account) then
    raise exception 'An invitation stays with whom it was made for, and ends when it was to end.' using errcode = 'insufficient_privilege';
  end if;
  if old.used is not null or old.taken_back is not null or old.until <= clock_timestamp() then
    raise exception 'An invitation that is over stays over.' using errcode = 'insufficient_privilege';
  end if;
  if new.used is not null or new.taken_back is not null then
    new.name := null;
    new.country := null;
    new.zone := null;
    new.size := null;
  end if;
  return new;
end $$;
create trigger begins before insert on company_invitation for each row execute function invitation_begins();
create trigger stays before update on company_invitation for each row execute function invitation_stays();

-- The app may make a company, and only the one of an invitation that holds and that this account has taken up. The name it gets here is the one it was made with: the one that holds stands with its main legal company.
create policy by_invitation on company as restrictive for insert to madav_app with check (exists (select from company_invitation i
  where i.company = company.id and i.account = nullif(current_setting('madav.account', true), '')::uuid and i.used is null and i.taken_back is null and i.until > now()));
grant insert on company to madav_app;

-- The legal companies of one company that uses the app. Each has its country, and what follows from it. So far there is the main one alone, and the company has its name.
create table legal_company (
  company uuid not null references company (id),
  id uuid default gen_random_uuid(),
  main boolean not null,
  name text not null check (length(trim(name)) between 1 and 200),
  country text not null check (country ~ '^[A-Z]{2}$'),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  dates text not null check (length(dates) between 1 and 40),
  numbers text not null check (length(numbers) between 1 and 40),
  zone text not null check (length(zone) between 1 and 100),
  primary key (company, id)
);
create unique index on legal_company (company) where main;
alter table legal_company enable row level security;
alter table legal_company force row level security;
create policy own_company on legal_company using (company = nullif(current_setting('madav.company', true), '')::uuid);
grant select, insert, update on legal_company to madav_app;

-- What a company has once. It always has a first person, who is one of its own.
create table company_setting (
  company uuid primary key references company (id),
  first_person uuid not null,
  size text not null check (length(size) between 1 and 20),
  foreign key (company, first_person) references entry (company, person)
);
alter table company_setting enable row level security;
alter table company_setting force row level security;
create policy own_company on company_setting using (company = nullif(current_setting('madav.company', true), '')::uuid);
grant select, insert, update on company_setting to madav_app;

-- The things of the list "what comes next" that are done or put away. One without a line here still stands on it.
create table next_thing (
  company uuid not null references company (id),
  thing text not null check (thing ~ '^[a-z]+(-[a-z]+)*$' and length(thing) <= 40),
  how text not null check (how in ('done', 'put-away')),
  since timestamptz not null default now(),
  primary key (company, thing)
);
alter table next_thing enable row level security;
alter table next_thing force row level security;
create policy own_company on next_thing using (company = nullif(current_setting('madav.company', true), '')::uuid);
grant select, insert, update, delete on next_thing to madav_app;
