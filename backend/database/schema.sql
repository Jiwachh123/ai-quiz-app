-- Run this ONCE in Supabase: Dashboard > SQL Editor > New query > paste > Run
create extension if not exists pgcrypto;

create table if not exists classroom_users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  password_hash text not null,
  role text not null check (role in ('teacher','student')),
  created_at timestamptz not null default now()
);

create table if not exists classroom_quizzes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references classroom_users(id) on delete cascade,
  title text not null,
  topic text not null,
  difficulty text not null,
  questions jsonb not null,
  join_code text not null unique,
  due_at timestamptz not null,
  time_limit_min int,
  finalized_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists classroom_members (
  quiz_id uuid not null references classroom_quizzes(id) on delete cascade,
  student_id uuid not null references classroom_users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (quiz_id, student_id)
);

create table if not exists classroom_submissions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references classroom_quizzes(id) on delete cascade,
  student_id uuid not null references classroom_users(id) on delete cascade,
  answers jsonb not null,
  correct_count int not null,
  total int not null,
  score int not null,
  time_taken int not null default 0,
  submitted_at timestamptz not null default now(),
  rank int,
  unique (quiz_id, student_id)
);

-- Only our server (service role key) may touch these tables.
alter table classroom_users enable row level security;
alter table classroom_quizzes enable row level security;
alter table classroom_members enable row level security;
alter table classroom_submissions enable row level security;
