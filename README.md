# EloHabit

**Build daily discipline with Elo ratings, guided habit timers, deep-work focus sprints, an AI habit coach, and a 26-second interactive Rewire experience for breaking bad-habit loops.**

Live app: **[elohabit.vercel.app](https://elohabit.vercel.app)**

---

## Why EloHabit?

Most habit trackers give you a fragile checkbox list and guilt-trip you when you miss a day. EloHabit treats consistency like a competitive rating system backed by behavioral science:

- **Elo & Honor Score:** Your consistency builds a live Elo rating and an EMA-smoothed Honor score, rewarding recovery and resilience instead of all-or-nothing perfection.
- **Guided Habit Sessions:** Start habits with built-in timers, step-by-step instructions, and focused ambient audio rather than mindless clicking.
- **Rewire Lab (Break Bad Habits):** A 26-second cinematic reset (`RewireCinemaFilm`) paired with an Obsidian WebGL shader, procedural Web Audio SFX, physiological sigh pacing, 3-3-3 grounding, and escalating app-friction tools.
- **AI Habit Coach (Gemini):** Powered by `gemini-3.5-flash-lite` via the Interactions API — gives concise bullet-point guidance and can **view, add, edit, swap, or delete** your habits directly with 1-tap Undo.
- **Progressive Systems & Missions:** Follow structured multi-week habit systems, tackle optional daily/weekly missions for XP and coins, and protect streaks with **Save Shields**.
- **Profile Studio & Friends:** Customize your profile with 8 banners and 8 avatar frames, add friends, view rankings, and message each other via Supabase Realtime.
- **Installable PWA & Reminders:** Works as a mobile app with home-screen shortcuts (`Rewire`, `Focus`, `Today`, `Profile`) and Service Worker-backed notifications that run reliably on Android Chrome and desktop browsers.

---

## Feature Overview

| Area | Highlights |
| --- | --- |
| **Today** | Daily habit path, guided `HabitSessionPlayer` timers, quick stats, and micro-interactions |
| **Systems** | Browse and activate structured progressive habit systems with built-in 100-habit catalog & custom 3D icons |
| **Focus** | Deep-work timer chamber (`15/5`, `25/5`, `50/10`, `90/20`, Strict Mode, NSDR), floating persistent focus bar, and synthesized ambient noise |
| **Rewire (`/rewire`)** | 26-second interactive cinema film, WebGL fluid shader, Web Audio SFX, physiological sigh pacer, grounding exercises, and urge telemetry |
| **AI Coach** | Context-aware Gemini assistant with structured JSON habit actions, safety caps, token optimization, and instant Undo |
| **Missions & Shop** | Optional side missions, XP, coins, streak-saving Save Shields, and leaderboard |
| **Guardrails** | Akrasia 7-day cooling queue for locked commitments, Inn Mode rest days, and Micro-Suck habit graduation |
| **Voice Journal** | Written notes plus private cloud-backed voice memos (Supabase Storage + local IndexedDB cache) |
| **Profile & Social** | Profile Studio cosmetics (8 banners, 8 frames), Friends Hub, direct messages, and live Honor water-ring |
| **Guest & Member Modes** | Try instantly as a guest (local storage) or sign in with Supabase Auth for cross-device sync, voice memos, social features, and advanced tools |

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide icons, custom GPU-composited CSS animations & WebGL shader
- **Audio & Media:** Procedural Web Audio API synthesizers (focus soundscapes + Rewire SFX), custom WebP 3D icons and cosmetics
- **AI Backend:** `@google/genai` (`gemini-3.5-flash-lite` via Interactions API) on Vercel Serverless (`api/assistant.ts`) and Express (`server.ts`)
- **Database, Auth & Storage:** Supabase (Postgres with 18 RLS-protected tables, Supabase Auth, private `voice-notes` Storage bucket, Realtime for friendships & DMs)
- **PWA:** Web App Manifest with 4 shortcuts, custom `public/sw.js` service worker, SW-first notifications
- **Testing & Hosting:** Node `tsx --test` test runner (17 files, 84 tests), Vercel production deployment

---

## Quick Start

### 1. Clone & Install
```bash
git clone https://github.com/Arsh4567/Atomic.git
cd Atomic
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | For AI features | Server-side Gemini API key (`api/assistant.ts` also checks common key aliases) |
| `GEMINI_MODEL` | Optional | Override default Gemini model (defaults to `gemini-3.5-flash-lite`) |
| `VITE_SUPABASE_URL` | For cloud sync / auth | Your Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | For cloud sync / auth | Your Supabase publishable/anon key |
| `APP_URL` | Optional | Deployed app URL for OAuth callbacks |

> **Tip:** The app works immediately in **Guest Mode** (local browser storage) even without Supabase configured, and AI onboarding falls back deterministically when `GEMINI_API_KEY` is absent.

### 3. Run Locally
```bash
npm run dev
```
Starts the Express + Vite server at `http://localhost:3000`.

### 4. Set Up Supabase (Optional, for Auth, Sync & Friends)
1. Create a Supabase project and enable the auth providers you want (Email/Password, Google OAuth, etc.).
2. Open the **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql).
   - This creates all 18 RLS-protected tables (including `public_profiles`, `friendships`, and `direct_messages`), triggers, Realtime publications, and the private `voice-notes` storage bucket.
3. If upgrading an older project that already ran the base schema, run [`supabase/social_upgrade.sql`](supabase/social_upgrade.sql).

---

## Scripts & Verification

```bash
npm run dev       # Local Express + Vite dev server (port 3000)
npm run lint      # TypeScript type check (tsc --noEmit)
npm test          # Run 17 test files (84 tests) via tsx --test
npm run build     # Production Vite build into dist/
npm run preview   # Preview dist/ build locally
npm start         # Run Express production server (NODE_ENV=production)
```

---

## Deployment (Vercel)

`vercel.json` is preconfigured for Vite static output (`dist/`), SPA route rewrites, immutable asset caching, `no-cache` headers for `/sw.js`, and the serverless `/api/assistant` function.

1. Import the repository into Vercel.
2. Add `GEMINI_API_KEY`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_PUBLISHABLE_KEY` in **Project Settings → Environment Variables**.
3. Push to `main` — Vercel builds and deploys automatically.

---

## Architecture

See **[ARCHITECTURE.md](ARCHITECTURE.md)** for the full breakdown of API routing, permission matrix, 18-table Supabase schema, localStorage keys, PWA service worker design, routing table, and folder structure.
