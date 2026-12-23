-- Run this ONCE in Supabase: Dashboard > SQL Editor > New query > paste > Run
-- Lets the teacher see why a classroom test was submitted automatically (tab switch, camera covered ...).
-- The app still works without it; the reason is just not saved.
alter table classroom_submissions add column if not exists submit_note text;
