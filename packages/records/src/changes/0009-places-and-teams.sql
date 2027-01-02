-- Places and teams, several legal companies, and who belongs where: docs/reference/places-and-teams.md.

-- One that is closed is never taken out. So whatever points to it from before still finds it.
alter table legal_company add column closed timestamptz;

-- Where people work. Its time zone follows from its country. "open" is there so that a key can ask for one that is open.
create table place (
  company uuid not null references company (id),
  id uuid default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 200),
  country text not null check (country ~ '^[A-Z]{2}$'),
  zone text not null check (length(zone) between 1 and 100),
  closed timestamptz,
  open boolean generated always as (closed is null) stored,
  primary key (company, id),
  unique (company, id, open)
);
alter table place enable row level security;
alter table place force row level security;
create policy own_company on place using (company = nullif(current_setting('madav.company', true), '')::uuid);
grant select, insert, update on place to madav_app;

-- Who works together. "above" is the team over it, and "above_level" on which level that one stands. A team stands one level under it.
-- So a circle cannot be: in one, each team would stand lower than itself. PostgreSQL moves the level of all teams under one that moves, and gives up at the 20th.
-- "needs_open": an open team stands under an open one alone, and a closed one may stay where it was.
create table team (
  company uuid not null references company (id),
  id uuid default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 200),
  above uuid,
  above_level integer,
  level integer generated always as (coalesce(above_level, 0) + 1) stored check (level between 1 and 20),
  closed timestamptz,
  open boolean generated always as (closed is null) stored,
  needs_open boolean generated always as (case when closed is null then true end) stored,
  primary key (company, id),
  unique (company, id, level),
  unique (company, id, open),
  check ((above is null) = (above_level is null)),
  foreign key (company, above, above_level) references team (company, id, level) on update cascade,
  foreign key (company, above, needs_open) references team (company, id, open)
);
create index on team (company, above);
alter table team enable row level security;
alter table team force row level security;
create policy own_company on team using (company = nullif(current_setting('madav.company', true), '')::uuid);
grant select, insert, update on team to madav_app;

-- To which legal company, place and team somebody belongs today. Without a line, or with nothing in "legal_company", it is the main one: so nobody is ever without.
-- "here" is there as long as they work here, and holds them to a place and a team that are open. Whoever has left keeps what they had, and holds nothing open.
-- It has a key of its own, so that a later step can take the rule "once a person" away and add days.
create table belonging (
  company uuid not null references company (id),
  id uuid default gen_random_uuid(),
  person uuid not null,
  legal_company uuid,
  place uuid,
  team uuid,
  here boolean default true check (here),
  primary key (company, id),
  constraint once_a_person unique (company, person),
  foreign key (company, person) references entry (company, person),
  foreign key (company, legal_company) references legal_company (company, id),
  foreign key (company, place) references place (company, id),
  foreign key (company, team) references team (company, id),
  foreign key (company, place, here) references place (company, id, open),
  foreign key (company, team, here) references team (company, id, open)
);
create index on belonging (company, legal_company);
create index on belonging (company, place);
create index on belonging (company, team);
alter table belonging enable row level security;
alter table belonging force row level security;
create policy own_company on belonging using (company = nullif(current_setting('madav.company', true), '')::uuid);
grant select, insert, update on belonging to madav_app;

-- What something was called, until when. The name of today stands with the thing itself. The app adds to this, and changes or removes nothing of it.
create table old_name (
  company uuid not null references company (id),
  id uuid default gen_random_uuid(),
  legal_company uuid,
  place uuid,
  team uuid,
  name text not null,
  until timestamptz not null,
  primary key (company, id),
  check ((case when legal_company is null then 0 else 1 end) + (case when place is null then 0 else 1 end) + (case when team is null then 0 else 1 end) = 1),
  foreign key (company, legal_company) references legal_company (company, id),
  foreign key (company, place) references place (company, id),
  foreign key (company, team) references team (company, id)
);
create index on old_name (company, legal_company, until);
create index on old_name (company, place, until);
create index on old_name (company, team, until);
alter table old_name enable row level security;
alter table old_name force row level security;
create policy own_company on old_name using (company = nullif(current_setting('madav.company', true), '')::uuid);
grant select, insert on old_name to madav_app;
