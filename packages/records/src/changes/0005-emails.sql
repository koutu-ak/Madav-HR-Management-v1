-- The list of emails to send: docs/reference/emails.md. An email is put here in the same transaction as the act that causes it, and is sent afterwards.

-- The emails of a company. What one says is taken out as soon as it is over: it can carry a code, or a link that opens something.
-- Then to whom, when, of what kind and how it ended stay.
-- "doubts": how often it may have gone out without anybody knowing. It is counted before the email is sent, so that it stands there when the app dies meanwhile.
create table email (
  company uuid not null references company (id),
  id uuid default gen_random_uuid(),
  kind text not null check (kind ~ '^[a-z]+(-[a-z]+)*$' and length(kind) <= 40),
  address text not null check (address like '%_@_%' and address !~ '[[:space:][:cntrl:]<>,;]' and length(address) <= 254),
  content jsonb,
  asked timestamptz not null default now(),
  state text not null default 'waiting' check (state ~ '^[a-z]+(-[a-z]+)*$' and length(state) <= 40),
  ended timestamptz,
  first_try timestamptz,
  tries integer not null default 0,
  doubts integer not null default 0,
  primary key (company, id),
  check ((state = 'waiting') = (ended is null)),
  check (state <> 'waiting' or content is not null)
);
-- Whether a person was reached at their address.
create index on email (company, lower(address), ended);
alter table email enable row level security;
alter table email force row level security;
create policy own_company on email using (company = nullif(current_setting('madav.company', true), '')::uuid);
grant select, insert, update on email to madav_app;

-- The same for what comes from us and speaks of no company, such as an alarm.
create table email_from_us (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind ~ '^[a-z]+(-[a-z]+)*$' and length(kind) <= 40),
  address text not null check (address like '%_@_%' and address !~ '[[:space:][:cntrl:]<>,;]' and length(address) <= 254),
  content jsonb,
  asked timestamptz not null default now(),
  state text not null default 'waiting' check (state ~ '^[a-z]+(-[a-z]+)*$' and length(state) <= 40),
  ended timestamptz,
  first_try timestamptz,
  tries integer not null default 0,
  doubts integer not null default 0,
  check ((state = 'waiting') = (ended is null)),
  check (state <> 'waiting' or content is not null)
);
grant select, insert, update on email_from_us to madav_app;

-- Whose turn it is. Who sends serves all companies and cannot list them, so this table says which emails wait, and holds three things alone:
-- the key of the email, the key of its company, and when it is next tried. Who takes an email moves that time on, and nobody else gets it until then.
-- The line goes when the email is over. In the trial it stays without a time, so that the page finds the email.
create table email_turn (
  id uuid not null,
  company uuid,
  next timestamptz default now(),
  unique (company, id)
);
create index on email_turn (company, next);
grant select, insert, update, delete on email_turn to madav_app;

-- PostgreSQL itself writes the turn of an email, in the same breath. So neither stands there without the other.
create function email_waits() returns trigger language plpgsql as $$
begin
  if new.state = 'waiting' then
    insert into public.email_turn (id, company) values (new.id, new.company);
  end if;
  return null;
end $$;
create function email_from_us_waits() returns trigger language plpgsql as $$
begin
  if new.state = 'waiting' then
    insert into public.email_turn (id) values (new.id);
  end if;
  return null;
end $$;
create function email_turn_by_itself() returns trigger language plpgsql as $$
begin
  if pg_trigger_depth() < 2 then
    raise exception 'Only an email itself writes its turn.' using errcode = 'insufficient_privilege';
  end if;
  return null;
end $$;

-- An email that waits and has no turn would wait for ever. So a turn goes, or loses its time, only together with an email that is over, and it never changes hands.
-- Who asks without naming the company does not see its email, and is refused too.
create function email_turn_stays() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id or new.company is distinct from old.company or new.next > clock_timestamp() + make_interval(days => 1) then
      raise exception 'The turn of an email stays with it.' using errcode = 'insufficient_privilege';
    end if;
    if new.next is not null then
      return null;
    end if;
  end if;
  if not exists (select from public.email e where e.company = old.company and e.id = old.id and e.state <> 'waiting')
    and not exists (select from public.email_from_us u where old.company is null and u.id = old.id and u.state <> 'waiting') then
    raise exception 'The turn of an email goes only when the email is over.' using errcode = 'insufficient_privilege';
  end if;
  return null;
end $$;
create function email_stays() returns trigger language plpgsql as $$
begin
  if new.id <> old.id or (new.state = 'waiting' and old.state <> 'waiting') then
    raise exception 'An email keeps its key, and one that is over stays over.' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;
create trigger stays after update or delete on email_turn for each row execute function email_turn_stays();
create trigger stays before update on email for each row execute function email_stays();
create trigger stays before update on email_from_us for each row execute function email_stays();
create trigger waits after insert on email for each row execute function email_waits();
create trigger waits after insert on email_from_us for each row execute function email_from_us_waits();
create trigger by_itself before insert on email_turn for each statement execute function email_turn_by_itself();
