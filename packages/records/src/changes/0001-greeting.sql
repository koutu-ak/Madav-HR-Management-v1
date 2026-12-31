-- The first shape of the records. Records from before the list of changes have this table already: it stays as it is.

-- One row at most: "one" can be nothing but true, and no two rows may share it.
create table if not exists greeting (
  one boolean primary key default true check (one),
  words text not null check (length(trim(words)) between 1 and 200)
);
