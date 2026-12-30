# EloHabit

**A free web app that helps students quit a habit, one clean day at a time: a 24-step roadmap, help in the moment an urge hits, daily habits and a study timer.**

Live app: **[elohabit.vercel.app](https://elohabit.vercel.app)**

---

## The idea

Quitting is a walk from night to morning. You pick what you want to quit and get a road with 24 small steps in five stages. Every clean day lights one of 90 lamps, and the sky over the app slowly turns from midnight to morning.

- **A slip is one day, not a reset.** Clean days are added up, not strung together. A slip does not count for that day, and every lamp stays lit.
- **13 roadmaps:** reels, gaming, phone at night, adult content, smoking and vaping, junk food, energy drinks, betting, shopping, weed, alcohol, pills or other drugs, and "something else" that you name yourself. Triggers, swaps, answers to excuses and what to expect are written for each one.
- **The wave:** a three-minute breathing exercise for the moment an urge hits, one tap away from every main screen.
- **Safety first:** the alcohol and drugs roadmaps ask people to talk to a doctor before they stop, and helplines are one scroll away. EloHabit is self-help, not medical care.
- **Private:** the plan works without an account and stays on the device until someone signs in. It is not sent to the AI coach, and notifications and activity logs never name the habit.

## Also in the app

- **Elo & Consistency:** Finished habits raise your Elo rating, missed habits lower it a little (at most 16 points a day). A Consistency score shows how steady you have been lately, so one bad day fades quickly.
- **Guided Habit Sessions:** Start habits with built-in timers, step-by-step instructions, and focused ambient audio rather than mindless clicking.
- **Rewire Lab (Break Bad Habits):** A 26-second cinematic reset (`RewireCinemaFilm`) paired with an Obsidian WebGL shader, procedural Web Audio SFX, physiological sigh pacing, 3-3-3 grounding, and escalating app-friction tools.
- **AI Habit Coach (Gemini):** Powered by `gemini-3.5-flash-lite` via the Interactions API — gives concise bullet-point guidance and can **view, add, edit, swap, or delete** your habits directly with 1-tap Undo.
- **Progressive Systems & Missions:** Follow structured multi-week habit systems, tackle optional daily/weekly missions for XP and coins, and protect streaks with **Save Shields**.
- **Profile Studio & Friends:** Customize your profile with 8 banners and 8 avatar frames, add friends, message each other via Supabase Realtime, and block or report anyone who misbehaves.
- **Installable PWA:** Works as a mobile app with home-screen shortcuts, and every screen opens offline. Changes made offline sync later. Reminders are reliable only while the app is open; true background reminders would need web push, which is not built yet.

---

## Feature Overview

| Area | Highlights |
| --- | --- |
| **Roadmap (`/roadmap`)** | The road with 24 steps, 90 lamps, day check-in, slip and catch-up flows, milestones, share picture, helplines |
| **Today** | Quit plan check-in, one suggested next habit, tap-to-complete list, guided `HabitSessionPlayer` timers, and today's progress |
| **More** | Everything else in one list: habits, systems, rules, journal, missions, profile, settings |
| **Systems** | Browse and activate structured progressive habit systems with built-in 100-habit catalog & custom 3D icons |
| **Focus** | Deep-work timer chamber (`15/5`, `25/5`, `50/10`, `90/20`, Strict Mode, NSDR), floating persistent focus bar, and synthesized ambient noise |
| **Urge help (`/sos`)** | The three-minute wave, plus Rewire: a 26-second interactive cinema film, WebGL fluid shader, Web Audio SFX, physiological sigh pacer, grounding exercises, and urge telemetry |
| **AI Coach** | Context-aware Gemini assistant with structured JSON habit actions, safety caps, token optimization, and instant Undo |
| **Missions & Shop** | Optional side missions, XP, coins, and streak-saving Save Shields |
| **Rules and rest days** | Limits that take 7 days to loosen, planned time off, and a daily difficulty rating |
| **Voice Journal** | Written notes plus private cloud-backed voice memos (Supabase Storage + local IndexedDB cache) |
| **Profile & Social** | Profile Studio cosmetics (8 banners, 8 frames), Friends Hub, direct messages, and live Honor water-ring |
| **Guest & Member Modes** | Try instantly as a guest (local storage) or sign in with Supabase Auth for cross-device sync, voice memos, social features, and advanced tools |

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide icons, View Transitions between screens, a small WebGL sky without a 3D library, self-hosted fonts
- **Audio & Media:** Procedural Web Audio API synthesizers (focus soundscapes + Rewire SFX), custom WebP 3D icons and cosmetics
- **AI Backend:** `@google/genai` (`gemini-3.5-flash-lite` via Interactions API) on Vercel Serverless (`api/assistant.ts`) and Express (`server.ts`)
- **Database, Auth & Storage:** Supabase (Postgres with 20 RLS-protected tables, Supabase Auth, private `voice-notes` Storage bucket, Realtime for friendships & DMs)
- **PWA:** Web App Manifest with 4 shortcuts, custom `public/sw.js` service worker, SW-first notifications
- **Testing & Hosting:** Node `tsx --test` test runner and GitHub Actions (`.github/workflows/ci.yml`), Vercel production deployment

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
| `GEMINI_API_KEY` | For AI features | Server-side Gemini API key. Never put it under a `VITE_` name, that would publish it |
| `GEMINI_MODEL_FLAMINGO` | Optional | Override model for **Flamingo** (talks & planning, defaults to `gemini-3.5-flash-lite`) |
| `GEMINI_MODEL_COMEBACK` | Optional | Override model for **Comeback** (actions & roadmaps, defaults to `gemini-helium`) |
| `AI_TARGET_USERS` | Optional | Target daily users sharing the pool (defaults to `100`) |
| `AI_DAILY_POOL_TOKENS` | Optional | Total daily server token pool (defaults to `2500000`, i.e. `25000` per user) |
| `AI_FLAMINGO_DAILY_LIMIT` | Optional | Daily Flamingo message cap per account (defaults to `25`) |
| `AI_COMEBACK_DAILY_LIMIT` | Optional | Daily Comeback action run cap per account (defaults to `5`) |
| `VITE_SUPABASE_URL` | For cloud sync / auth | Your Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | For cloud sync / auth | Your Supabase publishable/anon key |

> **Tip:** The app works immediately in **Guest Mode** (local browser storage) even without Supabase configured, and AI onboarding falls back deterministically when `GEMINI_API_KEY` is absent.

### 3. Run Locally
```bash
npm run dev
```
Starts the Express + Vite server at `http://localhost:3000`.

### 4. Set Up Supabase (Optional, for Auth, Sync & Friends)
1. Create a Supabase project and enable the auth providers you want (Email/Password, Google OAuth, etc.).
2. Open the **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql).
   - It creates every table, access rule and function, plus the private `voice-notes` storage bucket.
3. **Upgrading from 1.1 to 2.0:** no database change. Quit plans are stored in the existing `profiles.progression_state` column.
4. **Upgrading an older project:** run the same file again *before* you deploy the new app. It keeps existing data and is safe to repeat.

The AI assistant requires a signed-in user and distributes a daily token pool across 100 active users (`2,500,000` pool tokens → `25,000` tokens/user/day, `25` Flamingo chats, `5` Comeback action runs). Production limits live in `private.ai_config` (tamper-proof from browser clients) and one-time settlement IDs live in `private.ai_reservations`. Reports from users land in the `user_reports` table.

---

## Scripts & Verification

```bash
npm run dev       # Local Express + Vite dev server (port 3000)
npm run lint      # TypeScript type check (tsc --noEmit)
npm test          # Unit tests via tsx --test
npm run build     # Production Vite build into dist/
npm run preview   # Preview dist/ build locally
npm start         # Run the Express production server (run npm run build first)
```

---

## Deployment (Vercel)

`vercel.json` is preconfigured for Vite static output (`dist/`), SPA route rewrites, security headers, asset caching, and the serverless `/api/assistant` and `/api/onboarding` functions.

> The Content-Security-Policy in `vercel.json` allows `*.supabase.co`. If your Supabase project uses a custom domain, add it to `connect-src` and `media-src`.

1. Run `supabase/schema.sql` in Supabase (new and existing projects).
2. Import the repository into Vercel.
3. Add `GEMINI_API_KEY`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_PUBLISHABLE_KEY` in **Project Settings → Environment Variables**.
4. Push to `main` — Vercel builds and deploys automatically.

---

## Architecture

See **[ARCHITECTURE.md](ARCHITECTURE.md)** for the full breakdown of API routing, permission matrix, Supabase schema, localStorage keys, PWA service worker design, routing table, and folder structure.
