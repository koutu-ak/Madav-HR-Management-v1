-- The log of who did what: docs/reference/log.md. Each act is one line, in one chain for each company.
-- PostgreSQL itself numbers a line, gives it its time and its mark, and refuses whoever wants to change one or take one out.
-- A value never stands in it: only that the bank account was changed, never the number.

-- The people the log knows, under each name they had. They stand here as long as a line speaks of them.
create table log_person (
  company uuid not null references company (id),
  id uuid,
  name text not null check (length(name) between 1 and 200),
  primary key (company, id, name)
);

create table log (
  company uuid not null references company (id),
  number bigint,
  at timestamptz not null,
  kind text not null check (kind ~ '^[a-z]+(-[a-z]+)*$' and length(kind) <= 40),
  who uuid,
  who_name text,
  for_whom uuid,
  for_whom_name text,
  fields jsonb not null default '{}',
  mark bytea not null,
  primary key (company, number),
  foreign key (company, who, who_name) references log_person (company, id, name),
  foreign key (company, for_whom, for_whom_name) references log_person (company, id, name),
  check ((who is null) = (who_name is null)),
  check ((for_whom is null) = (for_whom_name is null))
);
create index on log (company, at, number);
create index on log (company, kind, number);
create index on log (company, who, number, kind);
create index on log (company, for_whom, number, kind);

-- Where the chain of a company begins and ends: its newest line, and the last one that went by the rule. Who writes a line holds it until the act is kept.
create table log_book (
  company uuid primary key references company (id),
  number bigint not null default 0,
  at timestamptz not null default now(),
  mark bytea not null default '',
  gone bigint not null default 0,
  gone_mark bytea not null default ''
);

-- How long a company keeps its log, in months. Without a line here it is 24. A shorter time waits: until "counts_from" has come, "months_before" holds.
create table log_keep (
  company uuid primary key references company (id),
  months integer not null check (months between 1 and 120),
  counts_from timestamptz not null,
  months_before integer not null
);

alter table log_person enable row level security;
alter table log_person force row level security;
create policy own_company on log_person using (company = nullif(current_setting('madav.company', true), '')::uuid);
alter table log enable row level security;
alter table log force row level security;
create policy own_company on log using (company = nullif(current_setting('madav.company', true), '')::uuid);
alter table log_book enable row level security;
alter table log_book force row level security;
create policy own_company on log_book using (company = nullif(current_setting('madav.company', true), '')::uuid);
alter table log_keep enable row level security;
alter table log_keep force row level security;
create policy own_company on log_keep using (company = nullif(current_setting('madav.company', true), '')::uuid);

-- What the role of the app may ask. What it may really do, the guards below decide.
grant select, insert, delete on log to madav_app;
grant select, insert, delete on log_person to madav_app;
grant select, insert, update on log_book to madav_app;
grant select, insert, update on log_keep to madav_app;

create function log_stays() returns trigger language plpgsql as $$
begin
  raise exception 'Nobody changes the log or takes a line out of it.' using errcode = 'insufficient_privilege';
end $$;

-- These tables are written by the guards of the log alone, never by a question of their own.
create function log_by_itself() returns trigger language plpgsql as $$
begin
  if pg_trigger_depth() < 2 then
    raise exception 'Only the log itself writes this.' using errcode = 'insufficient_privilege';
  end if;
  return null;
end $$;

-- A new line gets its number, its time and its mark here, whatever was handed in. The mark is made from the one before it and from all that stands in the line.
-- The check of the marks (src/log.ts) works it out in the same way.
create function log_adds() returns trigger language plpgsql as $$
declare
  book public.log_book;
begin
  if new.kind = 'log-removed' and pg_trigger_depth() < 2 then
    raise exception 'Only the log itself writes this.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.log_book (company) values (new.company) on conflict (company) do nothing;
  select * into strict book from public.log_book where company = new.company for update;
  new.number := book.number + 1;
  new.at := greatest(clock_timestamp(), book.at);
  new.mark := sha256(book.mark || convert_to(jsonb_build_array(new.company, new.number, (extract(epoch from new.at) * 1000000)::bigint,
    new.kind, new.who, new.who_name, new.for_whom, new.for_whom_name, new.fields)::text, 'UTF8'));
  update public.log_book set number = new.number, at = new.at, mark = new.mark where company = new.company;
  if new.who is not null then
    insert into public.log_person (company, id, name) values (new.company, new.who, new.who_name) on conflict do nothing;
  end if;
  if new.for_whom is not null then
    insert into public.log_person (company, id, name) values (new.company, new.for_whom, new.for_whom_name) on conflict do nothing;
  end if;
  return new;
end $$;

-- Lines go from the old end alone, and only those that are older than the company keeps them. That they went is a line itself.
create function log_goes() returns trigger language plpgsql as $$
declare
  whose uuid;
  went record;
  book public.log_book;
  keep integer;
begin
  select company into whose from gone_now limit 1;
  if whose is null then
    return null;
  end if;
  select * into strict book from public.log_book where company = whose for update;
  select count(*) as lines, min(number) as first, max(number) as last, min(at) as since, max(at) as until, bool_and(company = whose) as one into went from gone_now;
  -- The time is taken now, behind the lock. That of the beginning of the work can be older than what was changed meanwhile.
  select case when months >= months_before or counts_from <= clock_timestamp() then months else months_before end into keep from public.log_keep where company = whose;
  keep := coalesce(keep, 24);
  if not went.one or went.first <> book.gone + 1 or went.last - book.gone <> went.lines or went.until >= clock_timestamp() - make_interval(months => keep) then
    raise exception 'A line leaves the log only when it is older than the company keeps it.' using errcode = 'insufficient_privilege';
  end if;
  update public.log_book set gone = went.last, gone_mark = (select mark from gone_now where number = went.last) where company = whose;
  delete from public.log_person p where company = whose
    and not exists (select from public.log l where l.company = p.company and l.who = p.id and l.who_name = p.name)
    and not exists (select from public.log l where l.company = p.company and l.for_whom = p.id and l.for_whom_name = p.name);
  insert into public.log (company, kind, fields) values (whose, 'log-removed', jsonb_build_object(
    'from', to_char(went.since at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'to', to_char(went.until at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'count', went.lines, 'last', went.last, 'months', keep));
  return null;
end $$;

-- Longer counts at once. Shorter than what holds now counts after 30 days, and until then the older one holds.
-- PostgreSQL has the line for itself by now, so "old" is the newest there is, and the time is taken after whoever was before.
create function log_keeps() returns trigger language plpgsql as $$
declare
  holds integer := 24;
begin
  if tg_op = 'UPDATE' then
    holds := case when old.months >= old.months_before or old.counts_from <= clock_timestamp() then old.months else old.months_before end;
    new.company := old.company;
  end if;
  new.months_before := holds;
  new.counts_from := case when new.months < holds then clock_timestamp() + make_interval(days => 30) else clock_timestamp() end;
  return new;
end $$;

create trigger adds before insert on log for each row execute function log_adds();
create trigger stays before update on log for each statement execute function log_stays();
create trigger goes after delete on log referencing old table as gone_now for each statement execute function log_goes();
create trigger whole before truncate on log for each statement execute function log_stays();
create trigger by_itself before insert or update or delete on log_person for each statement execute function log_by_itself();
create trigger whole before truncate on log_person for each statement execute function log_stays();
create trigger by_itself before insert or update or delete on log_book for each statement execute function log_by_itself();
create trigger whole before truncate on log_book for each statement execute function log_stays();
create trigger keeps before insert or update on log_keep for each row execute function log_keeps();
create trigger stays before delete on log_keep for each statement execute function log_stays();
create trigger whole before truncate on log_keep for each statement execute function log_stays();

-- They work for whoever writes, also for one who takes the records over from somewhere else.
alter table log enable always trigger adds, enable always trigger stays, enable always trigger goes, enable always trigger whole;
alter table log_person enable always trigger by_itself, enable always trigger whole;
alter table log_book enable always trigger by_itself, enable always trigger whole;
alter table log_keep enable always trigger keeps, enable always trigger stays, enable always trigger whole;
