-- Made-up information for the trial of the changes (src/trial.ts). Nothing real, ever.
-- Every table has a line here, and every column holds something in at least one line. The trial is red otherwise.
-- "ask" names what the app answers from it. The trial asks before and after the changes, and the answers have to be the same.

-- ask: /api/greeting
insert into greeting (words) values ('Good morning, Amina. 你好 🙂');

insert into fault (kind, place, number, count, first_time, last_time) values ('records-busy', '/api/greeting', '482913', 3, '2026-12-30 08:15:00+00', '2026-12-31 09:30:00+00');
insert into alarm (kind, place, raised, ended) values ('backup-failed', 'records', '2026-12-30 02:00:00+00', '2026-12-30 04:00:00+00');
insert into company (name) values ('Paper Lantern Bakery'), ('Seven Kites Travel');
insert into log (company, kind, who, who_name, for_whom, for_whom_name) select id, 'signed-in', gen_random_uuid(), 'Amina Example', gen_random_uuid(), 'Bo Example' from company;
insert into log_keep (company, months) select id, 36 from company;
insert into email (company, kind, address, content, state, ended, first_try) select id, 'log-keep-shorter', 'amina@example.com', '{"subject": "A made-up email", "text": "Hello.", "html": "<p>Hello.</p>"}', 'sent', now(), now() from company;
-- One that waits has its turn, which PostgreSQL writes by itself.
insert into email (company, kind, address, content) select id, 'log-keep-shorter', 'bo@example.com', '{"subject": "A made-up email", "text": "Hello.", "html": "<p>Hello.</p>"}' from company;
insert into email_from_us (kind, address, content, state, ended, first_try) values ('alarm', 'alarms@example.com', '{"subject": "A made-up email", "text": "Hello.", "html": "<p>Hello.</p>"}', 'sent', now(), now());
insert into trial_version (days_ahead) values (40);
insert into account (address) values ('amina@example.com'), ('bo@example.com');
-- One entry that holds and one that is over, in each company. PostgreSQL writes account_company by itself.
insert into entry (company, account, name) select c.id, a.id, 'Amina Example' from company c, account a where a.address = 'amina@example.com';
insert into entry (company, account, name, ended) select c.id, a.id, 'Bo Example', now() from company c, account a where a.address = 'bo@example.com';
insert into known_browser (mark, account) select sha256('a made-up browser'), id from account where address = 'amina@example.com';
-- A sign-in begins only with a code that is used up in the same transaction. The second one is used, and no sign-in began with it.
insert into sign_in (browser, address, account, code, known) select sha256(name::bytea), sha256('amina@example.com'), id, sha256('a made-up code'), true from account, unnest(array['a made-up browser', 'another one']) name where address = 'amina@example.com';
update sign_in set used = encode(sha256('a made-up code'), 'hex') where browser = sha256('a made-up browser');
insert into session (mark, account, company, until) select sha256('a made-up key'), account, company, now() + interval '12 hours' from account_company order by company limit 1;
update sign_in set used = encode(sha256('a made-up code'), 'hex');
insert into email_to_account (id, address) values ('30000000-0000-4000-8000-000000000001', 'amina@example.com');
insert into sign_in_tries (address, browser, wrong, codes, waits_until) values (sha256('amina@example.com'), '', 2, 1, now());
insert into sign_in_wrong (quarter, wrong) values ('2026-12-31 09:30:00+00', 2);

-- Three invitations: one somebody is answering, one that is used, and one that was taken back. PostgreSQL itself says when each was made and until when it holds.
insert into company_invitation (mark, address) select sha256(name::bytea), name || '@example.com' from unnest(array['fay', 'amina', 'gus']) name;
update company_invitation set account = (select id from account where address = 'amina@example.com'), name = 'Blue Kettle Pottery', country = 'NZ', zone = 'Pacific/Auckland', size = '11-50' where address = 'fay@example.com';
update company_invitation set account = (select id from account where address = 'amina@example.com'), used = now() where address = 'amina@example.com';
update company_invitation set taken_back = now() where address = 'gus@example.com';
insert into legal_company (company, main, name, country, currency, dates, numbers, zone) select id, true, name, 'GB', 'GBP', 'dd/MM/yyyy', '1,234,567.89', 'Europe/London' from company;
-- The second one is for a later step. The records are ready for it.
insert into legal_company (company, main, name, country, currency, dates, numbers, zone) select id, false, 'Paper Lantern Oceania', 'NZ', 'NZD', 'dd/MM/yyyy', '1,234,567.89', 'Pacific/Auckland' from company;
insert into company_setting (company, first_person, size) select company, person, '11-50' from entry where name = 'Amina Example';
insert into next_thing (company, thing, how) select id, 'places', 'done' from company;

-- Places and teams. One of each is closed, one team stands under another, and one has had another name.
insert into legal_company (company, main, name, country, currency, dates, numbers, zone, closed) select id, false, 'Paper Lantern Past', 'GB', 'GBP', 'dd/MM/yyyy', '1,234,567.89', 'Europe/London', now() from company;
insert into place (company, name, country, zone, closed) select c.id, n.name, 'GB', 'Europe/London', n.closed from company c, (values ('Old mill', null), ('Harbour shop', now())) n (name, closed);
insert into team (company, name) select id, 'Baking' from company;
insert into team (company, name, above, above_level, closed) select company, n.name, id, level, n.closed from team, (values ('Night baking', null), ('Cake baking', now())) n (name, closed) where team.name = 'Baking';
insert into belonging (company, person, legal_company, place, team) select e.company, e.person, l.id, p.id, t.id from entry e join legal_company l on l.company = e.company and l.main
  join place p on p.company = e.company and p.closed is null join team t on t.company = e.company and t.name = 'Night baking' where e.ended is null;
insert into old_name (company, legal_company, name, until) select company, id, 'Paper Lantern', now() from legal_company where main;
insert into old_name (company, place, name, until) select company, id, 'Mill', now() from place where closed is null;
insert into old_name (company, team, name, until) select company, id, 'Bakers', now() from team where name = 'Baking';
