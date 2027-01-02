-- The list of emails to send: docs/reference/emails.md. An email is put here in the same transaction as the act that causes it, and is sent afterwards.

-- The emails of a company. What one says is taken out as soon as it is over: it can carry a code, or a link that opens something.
-- Then to whom, when, of what kind and how it ended stay.
create table email (
  company uuid not null references company (id),
  id uuid default gen_random_uuid(),
  kind text not null check (kind ~ '^[a-z]+(-[a-z]+)*$' and length(kind) <= 40),
  address text not null check (address like '%_@_%' and address !~ '[[:space:][:cntrl:]<>,;]' and length(address) <= 254),
  content jsonb,
  asked timestamptz not null default now(),
  state text not null default 'waiting' check (state ~ '^[a-z]+(-[a-z]+)*$' and length(state) <= 40),
  ended timestamptz,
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
  check ((state = 'waiting') = (ended is null)),
  check (state <> 'waiting' or content is not null)
);
grant select, insert, update on email_from_us to madav_app;

-- Whose turn it is. Who sends serves all companies and cannot list them, so this table says which emails wait: the key of each, and that of its company.
-- Nothing else of a company stands here. The line goes when the email is over. In the trial it stays without a next time, so that the page finds the email.
create table email_turn (
  id uuid primary key,
  company uuid,
  asked timestamptz not null default now(),
  next timestamptz default now(),
  first_try timestamptz,
  tries integer not null default 0,
  held_by uuid,
  held_until timestamptz,
  begun boolean not null default false
);
create index on email_turn (next);
create index on email_turn (asked);
grant select, insert, update, delete on email_turn to madav_app;
