-- Run this ONCE in Supabase: SQL Editor > New query > paste > Run
create table if not exists contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  subject text not null,
  message text not null,
  handled boolean not null default false,
  created_at timestamptz not null default now()
);

alter table contact_messages enable row level security;

grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
