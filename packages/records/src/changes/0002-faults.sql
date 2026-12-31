-- What went wrong in the app: each fault once, with how often it came. And the few serious things, the alarms.
-- Only these columns, and never a text of the fault itself: it could carry what somebody typed.

create table fault (
  kind text not null check (kind ~ '^[a-z]+(-[a-z]+)*$' and length(kind) <= 40),
  place text not null check (length(place) between 1 and 200),
  number text not null check (number ~ '^[0-9]{6}$'),
  count bigint not null check (count > 0),
  first_time timestamptz not null,
  last_time timestamptz not null,
  primary key (kind, place)
);

-- One line a case. While "ended" is empty the alarm goes on, and it is not raised again.
create table alarm (
  kind text not null check (kind ~ '^[a-z]+(-[a-z]+)*$' and length(kind) <= 40),
  place text not null check (length(place) between 1 and 200),
  raised timestamptz not null,
  ended timestamptz,
  primary key (kind, place)
);
