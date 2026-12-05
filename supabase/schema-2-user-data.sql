-- Run this ONCE in Supabase: SQL Editor > New query > paste > Run
-- Stores every user's quizzes, attempts, revision cards and study plan in the cloud.

create table if not exists user_items (
  user_id uuid not null references classroom_users(id) on delete cascade,
  kind text not null check (kind in ('quiz','attempt','revision','plan')),
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);

alter table user_items enable row level security;

-- Permissions for the server key (needed on newer Supabase projects)
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
