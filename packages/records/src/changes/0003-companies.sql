-- The companies that share the app, and what closes each off from the others: PostgreSQL shows a line only to the company
-- that was named for this one transaction. No company named: nothing is seen and nothing is written.
-- How a new table joins in: docs/reference/companies.md. The role madav_app is made by hand, once: docs/reference/records.md.

create table company (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 200)
);
alter table company enable row level security;
alter table company force row level security;
create policy own_company on company using (id = nullif(current_setting('madav.company', true), '')::uuid);
grant select on company to madav_app;

-- What belongs to no company. From here on the app asks with its own role, which may do these things and no more.
grant select on greeting to madav_app;
grant select, insert, update on fault to madav_app;
grant select, insert, update on alarm to madav_app;
