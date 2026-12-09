# AI Quiz Master

An AI-powered online quiz application built with **Next.js 15, TypeScript, Tailwind CSS, and Google Gemini**. Generate quizzes, test your knowledge, receive instant explanations, and track your learning progress.

## Features

- **User Authentication:** Separate Student and Teacher roles.
- **AI Quiz Generation:** Generate questions using Google Gemini.
- **Image to Quiz:** Upload or paste a screenshot or photo (or paste text) of a topic or syllabus and generate a quiz from it.
- **Adaptive Difficulty:** Difficulty indicators for quiz questions.
- **Student Dashboard:** View performance and learning analytics.
- **Teacher Dashboard:** Create and manage quizzes.
- **Instant Feedback:** Get answers and explanations immediately.
- **Progress Tracking:** Monitor performance and identify weak topics.
- **Modern UI:** Clean, responsive user interface.

## Tech Stack

| Category | Technology |
|---|---|
| Frontend | Next.js 15, React, TypeScript |
| Styling | Tailwind CSS |
| AI Integration | Google Gemini API |
| Authentication | LocalStorage (demo), bcryptjs |
| Icons | Lucide React |

## Getting Started

### Prerequisites

- Node.js installed
- npm installed
- Google Gemini API key

### 1. Clone the repository

```bash
git clone https://github.com/Jiwachh123/ai-quiz-app.git
cd ai-quiz-app
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure the Gemini API key

Create a `.env.local` file in the project root.

Add your Gemini API key:

```env
NEXT_PUBLIC_GEMINI_API_KEY=your_gemini_api_key
```

Get your API key from [Google AI Studio](https://aistudio.google.com/apikey).

**Security note:** The `NEXT_PUBLIC_` prefix exposes the key to the browser. This configuration should only be used for experimentation. Before deploying publicly, move Gemini API calls to server-side code and use a server-only environment variable such as `GEMINI_API_KEY`.

**Image to Quiz** reads images on the server. Add a server-only key (Groq is tried first if set, with Gemini as the backup):

```env
GEMINI_API_KEY=your_gemini_api_key
GROQ_API_KEY=your_groq_api_key
```

For deployment, also set `QUIZ_SESSION_SECRET` (at least 32 random characters). Without it, quizzes will not start in production. Generate one with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 4. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## How to Use

1. Register as a Student or Teacher.
2. Teachers can create quizzes using AI from the Teacher Dashboard.
3. Students can browse available quizzes or generate their own.
4. Take quizzes and receive instant feedback and scores.
5. Track performance and identify weak topics through the dashboard.

## Project Structure

Only two code folders at the top: `frontend/` and `backend/`. The root keeps just `package.json`, the README and your `.env.local`.

```text
ai-quiz-app/
├── frontend/                 <- the Next.js app + everything that runs in the browser
│   ├── app/                    URL router files Next.js requires (one-line files that point to views/ or backend/routes/)
│   ├── views/                  the screens (dashboard, login, quiz-create, classroom/..., admin ...)
│   ├── components/             reusable UI pieces (theme toggle, quiz report, celebration ...)
│   ├── lib/                    browser logic (auth client, cloud sync, storage, PDF reports, sounds)
│   ├── styles/globals.css      global styles and light/dark theme
│   ├── types/                  shared data types
│   └── next.config.ts, tailwind.config.ts, postcss.config.mjs, tsconfig.json
├── backend/                  <- everything that runs on the server
│   ├── routes/                 API handlers (accounts, quizzes, classroom, AI, admin, contact ...)
│   ├── lib/                    server logic (Supabase, sessions, adaptive engine, AI generators)
│   └── database/               SQL files to run once in Supabase
├── package.json, .env.local, README.md
```

Rules: `frontend/` never imports from `backend/` (except the one-line API files in `frontend/app/api/`). `backend/` only imports data types from `frontend/types`.
To add a page: create it in `frontend/views/`, then add a one-line file in `frontend/app/<route>/page.tsx`.
To add an API: create the handler in `backend/routes/`, then add `frontend/app/api/<route>/route.ts` that re-exports it.
Run with `npm run dev` (it starts the app in `frontend/`). Keep `.env.local` in the project root.

## Current Project Status

This project is a working frontend MVP.

- User and quiz data are stored in browser LocalStorage.
- Authentication is implemented for demonstration purposes.
- Adaptive difficulty indicators are available and can be extended with dynamic question generation.

## Future Improvements

- Integrate a real database using Supabase or PostgreSQL.
- Implement secure server-side authentication.
- Add dynamic adaptive question generation.
- Introduce multiplayer and live quizzes.
- Export quiz results as PDF reports.

## Author

**Jiwachh Kumar Yadav**

GitHub: [@Jiwachh123](https://github.com/Jiwachh123)

---

Built with ❤️ for educational purposes.
## Classroom (teachers and students)

Teachers create AI-generated quizzes with a deadline and a 6-letter join code. Students join with the code and
can attempt the quiz only until the deadline. After the deadline every submission is ranked, the teacher gets a
ranked class report (screen + PDF) and each student keeps the quiz, answers and rank permanently.

Setup:
1. Create a free project at https://supabase.com.
2. Supabase > SQL Editor > New query > paste the whole file `backend/database/schema.sql` > Run.
3. Supabase > Project Settings > API: copy the Project URL and the `service_role` key.
4. Add to `.env.local`: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `QUIZ_SESSION_SECRET` (see `.env.local.example`).
5. Restart `npm run dev` and open `/classroom`.

The service role key is server-only. Never commit `.env.local`.

## Cloud database for every user

All accounts (email/OTP, Google, classroom) and all user data (quizzes, attempts, revision cards, study plan) are stored in Supabase.
Run `backend/database/schema.sql` first, then `backend/database/schema-3-contact.sql` after it, then `backend/database/schema-2-user-data.sql` in the Supabase SQL Editor.
The browser keeps a fast local copy and saves every change to the cloud in the background; logging in on any device loads it back.
Accounts created before the cloud update (browser-only) move to the cloud when the user signs in with Google, or uses "Forgot password" once.
