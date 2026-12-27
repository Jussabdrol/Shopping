-- Slim Boodschappen — Railway Postgres schema
-- Run once against your Railway Postgres service. The app will also
-- attempt to auto-apply this schema on startup if the tables are
-- missing, so manual execution is optional.

create extension if not exists pgcrypto;

create table if not exists weeks (
  id         uuid primary key default gen_random_uuid(),
  week_num   integer not null unique,
  created_at timestamptz default now()
);

create table if not exists ingredients (
  id         uuid primary key default gen_random_uuid(),
  week_id    uuid references weeks(id) on delete cascade not null,
  day_key    text not null,
  name       text not null,
  category   text not null,
  position   integer default 0,
  created_at timestamptz default now()
);

create index if not exists ingredients_week_idx on ingredients(week_id);

create table if not exists checked_items (
  ingredient_id uuid primary key references ingredients(id) on delete cascade,
  created_at    timestamptz default now()
);

create table if not exists checked_days (
  week_id    uuid references weeks(id) on delete cascade not null,
  day_key    text not null,
  created_at timestamptz default now(),
  primary key (week_id, day_key)
);

create table if not exists ingredient_history (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  category   text not null,
  used_count integer default 1,
  updated_at timestamptz default now()
);

create index if not exists ingredient_history_used_idx
  on ingredient_history(used_count desc, updated_at desc);

-- Baby module: an editable check-off list per category.
-- Kept in its own tables so it never touches the grocery data.

create table if not exists baby_settings (
  id         boolean primary key default true check (id),
  title      text,
  due_date   date,
  due_approx boolean not null default false,
  due_label  text,
  seeded_at  timestamptz,
  updated_at timestamptz default now()
);

create table if not exists baby_categories (
  id         uuid primary key default gen_random_uuid(),
  label      text not null,
  position   integer not null default 0,
  created_at timestamptz default now()
);

create table if not exists baby_items (
  id          uuid primary key default gen_random_uuid(),
  category_id uuid not null references baby_categories(id) on delete restrict,
  title       text not null,
  note        text not null default '',
  due_date    date,
  position    integer not null default 0,
  done        boolean not null default false,
  done_at     timestamptz,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

create index if not exists baby_items_category_idx
  on baby_items(category_id, position);
