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
