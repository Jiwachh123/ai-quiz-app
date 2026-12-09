# Backend

Everything that runs on the server: API handlers (`routes/`), server logic (`lib/`) and the database SQL (`database/`).
Handlers here are plugged into Next.js by one-line files in `frontend/app/api/`.
Secrets (Supabase service key, AI keys) are only ever read here, never in `frontend/`.
