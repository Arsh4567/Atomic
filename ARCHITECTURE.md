# EloHabit — Architecture

Single source of truth for runtime routing, AI endpoints, authentication, permissions, Supabase schema, local caching, PWA delivery, and folder layout.

## 1. Runtime & API Routing

EloHabit ships as a React 19 + Vite SPA backed by two server runtimes that share the same Gemini **Interactions API** contract (`@google/genai`, default model `gemini-3.5-flash-lite`, `thinking_level: 'minimal'`, `max_output_tokens: 360`):

- **Production (Vercel):** Static SPA output from `dist/` + serverless function [`api/assistant.ts`](api/assistant.ts), configured via `vercel.json` (`rewrites` exclude `/api/`, `/assets/`, `/icons/`, `/sw.js`, `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest`, and `/icon.svg`).
- **Local / Self-hosted (`server.ts`):** Node + Express server (default port `3000`, `npm run dev` / `npm start`) mounting Vite middleware in dev and serving `dist/` with SPA fallback in production.

| Route | Runtime | Auth / Env | Purpose |
| --- | --- | --- | --- |
| `POST /api/assistant` | `api/assistant.ts` & `server.ts` | Gemini API key (auto-resolved via `resolveGeminiApiKey()` / `GEMINI_API_KEY`) | Habit coach chat with structured `{ reply, actions }` JSON output supporting `view`, `add`, `add_from_library`, `edit`, `swap`, and `delete` habit actions. Rate-limited per IP (25/min in `api/assistant.ts`, 20s `AbortController` timeout, `429` handling, reply sanitizer). |
| `POST /api/onboarding` | `server.ts` | `GEMINI_API_KEY` | Sends onboarding answers + catalog summary to Gemini and returns validated starting Elo, focus line, and starter habit IDs (deterministic client fallback in `src/services/aiOnboarding.ts` when unavailable). Rate-limited per IP (20/min). |
| `*` (dev / prod) | `server.ts` / Vercel | Public | Vite middleware in dev; `dist/` static assets with SPA fallback to `index.html` in prod. |

Security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy: camera=(), geolocation=()`) are set via `vercel.json`. Cache headers keep `/assets/` and `/icons/` immutable for 1 year while forcing revalidation on `/index.html` and `/sw.js`.

## 2. Authentication, Permissions & Roles

Handled by `src/lib/supabase.ts`, `src/hooks/useAuth.ts`, and `src/services/permissions.ts`:

- **Supabase Auth (Member role):** Email/password auth and PKCE OAuth helpers (`signInWithOAuth({ provider: 'google' })` when enabled in the Supabase project). First-time sign-in seamlessly migrates local guest state into Supabase.
- **Guest Mode (`elohabit.guest.v1`, `elohabit.guest.session.v1`):** Instant local exploration with centralized permission checks (`canAccess(role, permission)`):
  - **Allowed locally:** Daily habits (up to `GUEST_MAX_ACTIVE_HABITS = 3` additions), written journal notes (up to `GUEST_MAX_WRITTEN_NOTES = 3`), Rewire cinema lab, basic focus timer presets (15/5 & 25/5), and local storage persistence.
  - **Member-gated (`PermissionKey`):** `cloud_sync`, `voice_recording`, `akrasia_rules`, `inn_mode`, `full_plan_edit`, `catalog_import_export`, `ai_calibration`, `focus_advanced`, `proof_share`.

## 3. Data Layer & Sync

### Supabase Postgres, Storage & Realtime (`supabase/schema.sql`, `supabase/social_upgrade.sql`)
18 tables in `public`, **all protected by Row Level Security (`rls_enabled = true`)**:

- **Core user data (owner-only RLS):** `profiles`, `user_habits`, `custom_catalog_habits`, `daily_logs`, `day_history`, `elo_series`, `focus_sessions`, `urge_events`, `slip_logs`, `akrasia_rules`, `akrasia_pending_changes`, `ship_logs`, `failure_resumes`, `voice_notes`.
- **Missions & Leaderboard:** `leaderboard_entries`.
- **Social & Cosmetics (`supabase/social_upgrade.sql`):** `public_profiles`, `friendships`, `direct_messages` (with Realtime enabled on `friendships` and `direct_messages`, unique pair indexing, and `authenticated`-only policies; `anon` access revoked).
- **Private Storage bucket:** `voice-notes` (15 MB cap, audio MIME allowlist, owner-folder RLS policy).
- **Sync strategy (`src/services/supabaseSync.ts`, `src/services/socialService.ts`):** Hydrates once per authenticated user before pushing; background pushes are JSON-fingerprinted and debounced.

### Client-Side Storage & Caching
| Key / Store | Purpose |
| --- | --- |
| `elohabit.state.v2` | Schema-versioned `UserState` (`schemaVersion: 2`) with idempotent `migrateV1ToV2()` from `elohabit.state.v1`. |
| `elohabit.catalog.v1` | Split custom habit catalog (omitted when using the bundled 100-habit catalog). |
| `elohabit.guest.v1` / `elohabit.guest.session.v1` | Guest acknowledgment and session state. |
| `elohabit.urgeEvents.v2` / `elohabit.urgeSettings.v2` / `elohabit.urgeReminder.v2` | Local urge-interceptor logs, escalation cooldowns, and reminder state. |
| `elohabit.haptics.v1` | Haptics toggle preference. |
| IndexedDB `elohabit.voice.v1` | Local audio blob cache backing Supabase Storage playback. |

## 4. PWA, Service Worker & Reminders

- **`public/manifest.webmanifest`:** Standalone installable PWA with `192px`/`512px` icons and 4 home-screen shortcuts (`Rewire` → `/rewire`, `Focus` → `/focus`, `Today` → `/today`, `Profile` → `/profile`).
- **`public/sw.js`:** Registered from `src/main.tsx`; handles notification display/actions (`open-today`, `open-urge` → `/rewire`, `open-focus`, `open-profile`), vibration patterns, and push event hooks with `no-cache` delivery headers.
- **`src/services/reminders.ts`:** Async Service Worker-first `ServiceWorkerRegistration.showNotification()` delivery (avoids Android Chrome `Illegal constructor` errors on `new Notification()`).

## 5. Folder Layout

```text
api/
  assistant.ts           # Vercel serverless AI coach (Gemini Interactions API + JSON actions)
public/
  manifest.webmanifest   # PWA manifest + app shortcuts
  sw.js                  # Service worker (notifications, actions, push hooks)
  robots.txt / sitemap.xml
  icons/                 # App icons (192/512), 100 habit WebPs, nav icons, shortcut PNGs
  profile/
    banners/             # 8 Profile Studio banner WebPs
    frames/              # 8 Profile Studio avatar frame WebPs
supabase/
  schema.sql             # Full 18-table Postgres schema, RLS policies, voice-notes bucket
  social_upgrade.sql     # Incremental social migration (public_profiles, friendships, direct_messages)
src/
  main.tsx               # App bootstrap + SW registration
  App.tsx                # State orchestrator, routing, lazy-loaded views, global modals/drawers
  types.ts               # Domain types (UserState v2, habits, systems, missions, cosmetics, sync)
  index.css              # Tailwind v4 + stylesheet imports
  lib/
    supabase.ts          # Singleton Supabase client & auth helpers
  styles/
    tokens.css           # Light/Dark & Circadian semantic design tokens
    base.css             # Reset, typography, surfaces, reduced-motion, focus-visible
    animations.css       # Compositor-safe GPU animations
    emojis.css           # 3D icon/emoji styling
    profileEffects.css   # Profile Studio banner & frame effects
    rewireWorld.css      # Rewire 26s Cinema Film visual styling
  engine/
    eloEngine.ts         # Elo v2 rollover, EMA Honor, Flow Surge, Micro-Suck, Inn Mode
    akrasiaEngine.ts     # 7-day cooling queue for locked commitments
    missionsEngine.ts    # Daily/weekly missions, XP, coins, Save Shield, leaderboard helpers
  data/
    habitsCatalog.ts     # 100-habit default catalog, validation, curated starter packs
    progressiveSystems.ts# Structured progressive habit systems & challenges
    profileCosmetics.ts  # 8 banners + 8 frames catalog & unlock rules
    rewireContent.ts     # Core habit loops surfaced in Rewire (`REWIRE_LOOPS`)
  services/
    permissions.ts       # AuthRole & PermissionKey matrix + guest limits
    storage.ts           # Validated localStorage persistence & migrateV1ToV2()
    supabaseSync.ts      # Normalized cloud hydration, fingerprinted sync, voice Storage
    socialService.ts     # Friends, requests, DMs, public profile sync
    aiHabitActions.ts    # Structured AI habit action parser, caps, undo snapshots
    aiOnboarding.ts      # /api/onboarding client + deterministic fallback
    ritualService.ts     # Morning/Shutdown rituals, Ship Log, Failure Resume
    urgeService.ts       # Escalating friction, urge events, daily telemetry
    focusService.ts      # Ultradian presets, gap rests, bout cap
    focusAudio.ts        # Web Audio ambient synthesizer (brown/pink/binaural)
    rewireAudio.ts       # Web Audio SFX & ambient engine for Rewire Cinema
    reminders.ts         # SW-first notification scheduling & dispatch
    voiceDb.ts           # IndexedDB audio blob store
  hooks/
    useAuth.ts           # Supabase session + guest mode lifecycle
    useCircadianTheme.ts # Theme phase calculation (daylight | dusk | monk)
    useFocusTimer.ts     # Shared focus timer state driving FocusView & FloatingFocusBar
    useCountdown.ts      # Drift-free countdown timer
    usePwaInstall.ts     # BeforeInstallPrompt & install state
    usePrefersReducedMotion.ts
    useTiltPress.ts
  components/
    Navigation.tsx       # Responsive sidebar/bottom nav & quick actions
    AuthLandingView.tsx  # Entry sign-in & guest launch view
    OnboardingView.tsx   # Guided onboarding flow (+ onboarding/ steps & DeepCalibrationModal)
    TodayView.tsx        # Daily habit path, HabitSessionPlayer, quick stats
    SystemsView.tsx      # Progressive habit systems browser & activation
    FocusView.tsx        # Deep-work timer chamber (+ FloatingFocusBar)
    UrgeSosView.tsx      # Rewire hub mounting the 26s RewireCinemaFilm & urge logs
    InterceptView.tsx    # Direct /intercept pause gate
    MissionsView.tsx     # Side missions, XP/coin rewards, Save Shield, leaderboard
    VoiceJournalView.tsx # Text notes & private Supabase voice memos
    ProgressView.tsx     # Elo chart, consistency heatmap, catalog browser
    GuardrailsView.tsx   # Akrasia rules, Inn Mode rest scheduler, Micro-Suck tracker
    ProfileView.tsx      # Profile Studio banners/frames, Honor ring, Friends Hub
    HonorScoreView.tsx   # Dedicated EMA Honor water-ring view
    SettingsView.tsx     # Theme, reminders, shortcuts, sync, backups
    AiAssistantDrawer.tsx# Floating Gemini coach with inline checklist & 1-tap Undo
    rewire/              # RewireCinemaFilm.tsx, ObsidianFluidShader.tsx
    profile/             # ProfileBannerCard.tsx, ProfileStudioModal.tsx, FriendsHubModal.tsx
    urge/                # UrgeInterceptorView, PhysiologicalSighPacer, GroundingAndVent, etc.
    today/               # HabitSessionPlayer.tsx
    auth/                # AuthModal.tsx, AuthPanel.tsx
    ui/                  # Modal, FeatureGate, PageHeader, ActionCheckButton, CelebrationBurst, etc.
```

## 6. Client Routing

All routes resolve inside `src/App.tsx` (supporting clean paths and hash fallback):

| Path | View | Notes |
| --- | --- | --- |
| `/` or `/today` | `TodayView` | Daily habit path & guided timers |
| `/systems` | `SystemsView` | Progressive habit systems |
| `/focus` | `FocusView` | Deep-work timer & soundscapes |
| `/rewire`, `/sos`, `/urge`, `/urge-sos` | `UrgeSosView` | Rewire 26s Cinema Film & urge-reset lab |
| `/intercept` | `InterceptView` | Direct pause-gate deep link (bypasses login/onboarding) |
| `/missions` | `MissionsView` | Optional side missions, XP, coins & leaderboard |
| `/voice` | `VoiceJournalView` | Written notes & private voice memos |
| `/progress` | `ProgressView` | Elo trend, heatmap & habit catalog |
| `/guardrails` | `GuardrailsView` | Akrasia rules, Inn Mode & Micro-Suck graduation |
| `/profile` | `ProfileView` | Profile Studio, Friends Hub & DMs |
| `/honor` | `HonorScoreView` | Dedicated Honor Score water-ring view |
| `/settings` | `SettingsView` | Theme, reminders, account sync & export |
| `/welcome` or `/landing` | `AuthLandingView` | Landing / auth entry screen |

## 7. Performance & Verification

- **Code splitting:** Heavy views (`ProfileView`, `SystemsView`, `UrgeSosView`, `InterceptView`, `AiAssistantDrawer`, `SettingsView`, etc.) are lazy-loaded; main entry chunk stays under `190 kB` raw (~`57 kB` gzip).
- **Test suite (`npm test`):** 17 test files (`tsx --test 'src/**/*.test.ts'`, 84 tests) covering Elo/Akrasia/Missions engines, storage migration, permissions, AI habit actions & onboarding, reminders, circadian theming, focus/urge/ritual services, Rewire audio, cosmetics, and animation utilities.
- **Type safety:** `npm run lint` (`tsc --noEmit`) and strict `--noUnusedLocals --noUnusedParameters` both pass with zero errors.
