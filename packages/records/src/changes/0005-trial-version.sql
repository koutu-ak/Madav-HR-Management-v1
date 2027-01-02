-- The trial version: docs/reference/online.md. Its one line says that these records hold made-up companies and people alone, and by how many days
-- the day is moved forward there. In the records of real people this table stays empty. The role of the app reads it and never writes it.

create table trial_version (
  one boolean primary key default true check (one),
  days_ahead integer not null default 0 check (days_ahead between 0 and 3650)
);
grant select on trial_version to madav_app;
