# Adaptive AI Quiz Application

An AI-powered adaptive quiz platform built with **Next.js 15, TypeScript and Tailwind CSS**, with a Supabase cloud database. Anyone can generate and practise quizzes on any topic; teachers can also run timed, ranked quizzes for a class.

## Features

**Quizzes**
- **Adaptive quizzes:** type any topic (or paste a syllabus). Difficulty rises and falls with your answers, in batches, up to 50 questions.
- **Topic understanding:** for exam-style topics (e.g. "TCS aptitude 2025") the AI first works out the exam's sections and question style, then writes practice questions, not questions about the exam itself.
- **Quiz from image or text:** upload or paste a screenshot, photo or text of notes or a paper and turn it into a quiz.
- **Verify button:** if you think an answer is wrong, a *different* AI than the one that wrote the question re-checks it.
- **Skip and timer, sounds and animations** for correct answers.
- **Reattempt, revision cards and a study plan** built from your weak topics.
- **Analysis and PDF reports** for every attempt.

**Classroom (teachers and students)**
- Teachers generate a quiz, set a deadline and share a 6-letter join code.
- Students join with the code and can attempt only until the deadline.
- After the deadline every submission is checked and ranked (score first, then time; ties share a rank). The teacher gets a ranked class report (screen + PDF) and each student keeps the quiz, answers and rank permanently.
- Teachers can export the question paper as a PDF.
- **Proctored tests:** students must allow camera and microphone (checked live in the browser, nothing recorded or uploaded). Switching tab or app, leaving full screen, closing the page, covering the camera, a second person in view or continuous talking submits the test immediately, and the teacher sees the reason next to the student's name. Camera and microphone need `https://` or `localhost`.
- Every student sees the questions and answer options in a different order.

**Accounts and platform**
- Email + OTP sign-up, Google sign-in, forgot-password. Accounts and all user data live in Supabase, so they follow you to any device.
- Session login: closing the browser signs you out, and forms do not auto-fill old credentials.
- Light and dark theme.
- **Admin panel** (`/admin`): users, quizzes, deadlines, and a contact-message inbox with an unread-count bell.
- **Contact page** for feedback and questions.

## Tech Stack

| Category | Technology |
|---|---|
| App | Next.js 15 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 3.4, Lucide icons |
| Database | Supabase (Postgres, accessed from the server) |
| AI | Groq (gpt-oss), Google Gemini, OpenRouter (Llama), used as backups for each other |
| Auth | Email OTP, Google OAuth, encrypted session cookie (AES-256-GCM), bcryptjs |

## Project Structure

Only two code folders: `frontend/` and `backend/`. The root keeps `package.json`, this README and your `.env.local`.

```text
ai-quiz-app/
├── frontend/                 <- the Next.js app + everything that runs in the browser
│   ├── app/                    URL router files Next.js requires (one-line files pointing to views/ or backend/routes/)
│   ├── views/                  the screens (home, login, dashboard, quiz-create, classroom/..., admin ...)
│   ├── components/             reusable UI (theme toggle, admin bell, quiz report, celebration ...)
│   ├── lib/                    browser logic (auth client, cloud sync, storage, PDF reports, sounds)
│   ├── styles/globals.css      global styles and the light/dark theme
│   ├── types/                  shared data types
│   └── next.config.ts, tailwind.config.ts, postcss.config.mjs, tsconfig.json
├── backend/                  <- everything that runs on the server
│   ├── routes/                 API handlers (accounts, quizzes, classroom, AI, admin, contact ...)
│   ├── lib/                    server logic (Supabase, sessions, adaptive engine, AI generators)
│   └── database/               SQL files to run once in Supabase
├── package.json, .env.local, README.md
```

Rules: `frontend/` never imports from `backend/` (except the one-line API files in `frontend/app/api/`). `backend/` only imports data types from `frontend/types`.

- **Add a page:** create it in `frontend/views/`, then add a one-line `frontend/app/<route>/page.tsx` that re-exports it.
- **Add an API:** create the handler in `backend/routes/`, then add `frontend/app/api/<route>/route.ts` that re-exports it.

## Getting Started

### Prerequisites

- Node.js and npm
- A free [Supabase](https://supabase.com) project
- At least one AI key: [Groq](https://console.groq.com) and/or [Google Gemini](https://aistudio.google.com/apikey) (both recommended)

### 1. Clone and install

```bash
git clone https://github.com/Jiwachh123/ai-quiz-app.git
cd ai-quiz-app
npm install
```

### 2. Set up the database

1. Supabase > SQL Editor > New query.
2. Run these files from `backend/database/` one at a time, in this order: `schema.sql`, `schema-3-contact.sql`, `schema-2-user-data.sql`, `schema-4-proctoring.sql`.
3. Supabase > Project Settings > API: copy the Project URL and the secret / `service_role` key.

### 3. Add your keys

Copy `.env.local.example` to `.env.local` in the project root and fill it in (see the file for every setting). The main ones:

```env
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...
QUIZ_SESSION_SECRET=...        # random text, 32+ characters
GROQ_API_KEY=...
GEMINI_API_KEY=...
ADMIN_EMAILS=you@gmail.com     # who can open /admin
```

Generate a session secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Never commit `.env.local`. All keys are server-only.

### 4. Run

```bash
npm run dev -- -p 3000
```

Open [http://localhost:3000](http://localhost:3000).

## How It Works

- **Question writing:** Groq first, then Gemini, then OpenRouter if one fails. **Verify** tries Gemini first, so you get a second opinion from a different model.
- **Sync:** the browser keeps a fast local copy; every change is saved to Supabase in the background and loaded back on login from any device.
- **Admin:** only emails listed in `ADMIN_EMAILS` can open `/admin`. Admins can manage roles, delete users or quizzes and change deadlines, but cannot reset anyone's password.

## Notes and Limits

- AI answers can occasionally be wrong. Use **Verify**, and for real exam papers paste the actual questions into *Quiz from Image / Text*; the AI cannot fetch real previous-year papers.
- Light-mode colours are generated from the dark theme, so a few spots may look slightly off.

## Future Improvements

- Live and multiplayer quizzes.
- More question types (multi-select, numeric, short answer).
- Deploy a public version.

## Author

**Jiwachh Kumar Yadav**

GitHub: [@Jiwachh123](https://github.com/Jiwachh123)

---

Built for educational purposes.
