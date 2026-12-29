# EloHabit — Architecture

Single source of truth for runtime routing, AI endpoints, authentication, permissions, Supabase schema, local caching, PWA delivery, and folder layout.

## 1. Runtime & API Routing

EloHabit ships as a React 19 + Vite SPA. The AI endpoints exist once, in `api/`, and run in two places:

- **Production (Vercel):** static SPA from `dist/` plus the functions in `api/`, configured in `vercel.json`.
- **Local / self-hosted (`server.ts`):** Express (port `3000`, or `PORT`) calls the same handlers. Vite middleware in dev, `dist/` with SPA fallback for `npm start`.

| Route | File | Purpose |
| --- | --- | --- |
| `POST /api/assistant` | `api/assistant.ts` | Habit coach chat. Returns `{ reply, actions }`; actions are `view`, `add`, `add_from_library`, `edit`, `swap`, `delete`. |
| `POST /api/onboarding` | `api/onboarding.ts` | Turns setup answers into starting Elo, a focus line and starter habit IDs. The client falls back to `src/services/aiOnboarding.ts`. |

Both go through `beginAiRequest()` in `api/_lib/core.ts`: POST only, server key present, a valid Supabase session (`401` otherwise), the daily allowance `consume_ai_quota()` (80 calls per account, shared by all server instances) and a 25 per minute limit. A deployed server without Supabase refuses AI calls, so it can never be an open proxy.

Security headers, including a Content-Security-Policy, are set in `vercel.json`. `/assets/` is immutable (hashed names); `/icons/` is cached for a day because its names do not change.

## 2. Authentication, Permissions & Roles

Handled by `src/lib/supabase.ts`, `src/hooks/useAuth.ts`, and `src/services/permissions.ts`:

- **Supabase Auth (Member role):** Email/password auth and PKCE OAuth helpers (`signInWithOAuth({ provider: 'google' })` when enabled in the Supabase project). Guest progress moves into a new account; if the account already has progress, the user chooses which to keep.
- **Guest Mode (`elohabit.guest.v1`, `elohabit.guest.session.v1`):** Instant local exploration with centralized permission checks (`canAccess(role, permission)`):
  - **Allowed locally:** Daily habits (up to `GUEST_MAX_ACTIVE_HABITS = 3` additions), written journal notes (up to `GUEST_MAX_WRITTEN_NOTES = 3`), Rewire cinema lab, basic focus timer presets (15/5 & 25/5), and local storage persistence.
  - **Member-gated (`PermissionKey`):** `cloud_sync`, `voice_recording`, `akrasia_rules`, `inn_mode`, `full_plan_edit`, `catalog_import_export`, `ai_calibration`, `focus_advanced`, `proof_share`.

## 3. Data Layer & Sync

### Supabase (`supabase/schema.sql`, safe to run again)
20 tables in `public`, all with Row Level Security. `private` holds helpers the REST API does not expose.

- **Owner-only:** `profiles`, `user_habits`, `custom_catalog_habits`, `daily_logs`, `day_history`, `elo_series`, `focus_sessions`, `urge_events`, `slip_logs`, `akrasia_rules`, `akrasia_pending_changes`, `ship_logs`, `failure_resumes`, `voice_notes`, `leaderboard_entries` (no longer written by the app).
- **Social:** `public_profiles`, `friendships`, `direct_messages`, `user_blocks`, `user_reports` (write-only for users). Column grants stop people from changing who a request or message is from. Blocking ends the friendship and hides both profiles.
- **Public scores:** habits are self-reported, so the server cannot prove a score. `private.limit_public_score()` only lets public Elo and streak rise as fast as an honest user could earn them.
- **Storage bucket `voice-notes`:** private, 15 MB cap, owner folder only.

### Sync (`useCloudSync.ts`, `supabaseSync.ts`, `stateMerge.ts`, `syncMeta.ts`)
1. localStorage is what the app reads and writes. Every change is saved there at once, online or not.
2. `profiles.sync_rev` counts cloud saves. The device remembers the last revision and state both sides agreed on (`base`).
3. `push_user_state(expected_rev, payload)` saves everything in one transaction, or nothing if another device saved first.
4. On a conflict the app loads the cloud state and does a three-way merge (`base`, local, cloud): completed days are replayed through the Elo engine, so each habit counts once.
5. Signing out removes personal data from the device, after a warning if something is not backed up. Guest progress is never merged into an existing account without asking.

### Client-Side Storage & Caching
| Key / Store | Purpose |
| --- | --- |
| `elohabit.state.v2` | Schema-versioned `UserState` (`schemaVersion: 2`) with idempotent `migrateV1ToV2()` from `elohabit.state.v1`. |
| `elohabit.catalog.v1` | Split custom habit catalog (omitted when using the bundled 100-habit catalog). |
| `elohabit.guest.v1` / `elohabit.guest.session.v1` | Guest acknowledgment and session state. |
| `elohabit.urgeEvents.v2` / `elohabit.urgeSettings.v2` / `elohabit.urgeReminder.v2` | Local urge-interceptor logs, escalation cooldowns, and reminder state. |
| `elohabit.sync.v1` / `elohabit.sync.stamp` / `elohabit.pending.*` | Whose data is on this device, the last agreed cloud state, and unsynced work of a signed-out account. |
| `elohabit.haptics.v1` | Haptics toggle preference. |
| IndexedDB `elohabit.voice.v1` | Local audio blob cache backing Supabase Storage playback. |

### Quit plans (`src/engine/quitEngine.ts`, `src/data/quitTargets.ts`, `src/data/quitRoadmap.ts`)
- `UserState.quitPlans` holds up to one running plan and the ended ones. A plan has `days` (`YYYY-MM-DD` → `clean` or `slip`), `steps`, `slips`, and the person's own rule, reason and swap.
- Progress is the **number of clean days**, never the streak. `lightForCleanDays()` turns it into the 0 to 1 light level that every sky reads.
- `buildRoadmap(target)` fills 24 step templates with the texts of the chosen target. Step ids are stable, because plans store them.
- In the cloud the plans sit in `profiles.progression_state.quitPlans`. `mergeQuitPlans()` merges two devices day by day and step by step; if one says clean and the other says slip for the same day, the slip stays.
- Rewards are XP and coins only. Quit plans do not touch Elo, so nobody gains from reporting a day that was not clean.
- Nothing about a plan goes to `/api/assistant` or `/api/onboarding`. Urges beaten in the wave are logged as "Urge wave", without the habit's name.

### Motion (`src/components/sky/`, `src/utils/screenTransition.ts`)
- `SkyScene` draws the sky with one WebGL triangle: about 30 frames a second, paused off screen, lower resolution on slow phones, a CSS gradient without WebGL. `LampRoad` draws the road on a 2D canvas.
- `changeScreen()` wraps route changes in the View Transitions API and falls back to an instant change. The sky card moves between Today and Roadmap as one object.
- With reduced motion the sky is a still picture, screens change at once and numbers do not count up.

## 4. PWA, Service Worker & Reminders

- **`public/manifest.webmanifest`:** Standalone installable PWA with `192px`/`512px` icons and 4 home-screen shortcuts (`I feel an urge` → `/sos`, `My roadmap` → `/roadmap`, `Focus` → `/focus`, `Today` → `/today`).
- **`public/sw.js`:** caches every built file listed in `/asset-list.json` (written by a plugin in `vite.config.ts`), so all screens open offline. Handles notification taps without reloading the app. API and Supabase calls are never cached.
- **`src/services/reminders.ts`:** reminders are timers in the open app, plus Periodic Background Sync on installed Android apps, which the browser may run late or not at all. Real background reminders need web push and a server job.

## 5. Folder Layout

```text
api/
  _lib/core.ts           # Shared by all endpoints: account check, limits, input cleaning
  assistant.ts           # AI coach (Gemini Interactions API + JSON actions)
  onboarding.ts          # AI starter plan
public/
  manifest.webmanifest   # PWA manifest + app shortcuts
  sw.js                  # Service worker (offline files, notification taps)
  robots.txt / sitemap.xml
  og-image.jpg           # Picture shown when the link is shared
  icons/                 # App icons (192/512), 100 habit WebPs, nav icons, shortcut PNGs
  profile/
    banners/             # 8 Profile Studio banner WebPs
    frames/              # 8 Profile Studio avatar frame WebPs
supabase/
  schema.sql             # Complete schema, access rules, functions and voice-notes bucket; also the upgrade script
  social_upgrade.sql     # Replaced by schema.sql, kept as a pointer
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
    roadmap.css          # Sky, road, landing, setup, wave, screen transitions
    rewireWorld.css      # Rewire 26s Cinema Film visual styling
  engine/
    eloEngine.ts         # Elo v2 rollover, EMA Honor, Flow Surge, Micro-Suck, Inn Mode
    eloEngineV3.ts       # Current Elo rules: gains, missed-habit losses, level-ups, day rollover
    quitEngine.ts        # Quit plans: days, steps, slips, stats
    akrasiaEngine.ts     # 7-day cooling queue for locked commitments
    missionsEngine.ts    # Daily/weekly missions, XP, coins, Save Shield
  data/
    habitsCatalog.ts     # 100-habit default catalog, validation, curated starter packs
    quitTargets.ts       # The 13 things to quit: triggers, swaps, what to expect, safety notes
    quitRoadmap.ts       # The 24 step templates in 5 stages
    progressiveSystems.ts# Structured progressive habit systems & challenges
    profileCosmetics.ts  # 8 banners + 8 frames catalog & unlock rules
    rewireContent.ts     # Core habit loops surfaced in Rewire (`REWIRE_LOOPS`)
  services/
    permissions.ts       # AuthRole & PermissionKey matrix + guest limits
    storage.ts           # Validated localStorage persistence & migrateV1ToV2()
    supabaseSync.ts      # Load and save through push_user_state, voice Storage, account deletion
    stateMerge.ts        # Three-way merge of two devices
    syncMeta.ts          # What was last synced, and for whom
    socialService.ts     # Friends, requests, DMs, block, report, public profile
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
    useCloudSync.ts      # Sync loop, conflicts, guest choice, offline retry
    useQuitPlan.ts       # The running plan and its actions, shared by all screens
    useDialog.ts         # Escape, focus trap, scroll lock and focus restore for dialogs
    useCircadianTheme.ts # Theme phase calculation (daylight | dusk | monk)
    useFocusTimer.ts     # Shared focus timer state driving FocusView & FloatingFocusBar
    useCountdown.ts      # Drift-free countdown timer
    usePwaInstall.ts     # BeforeInstallPrompt & install state
    usePrefersReducedMotion.ts
    useTiltPress.ts
  components/
    Navigation.tsx       # Top bar / phone tab bar, sync and offline message
    MoreView.tsx         # List of every other screen
    landing/             # LandingView (first page), WaveCurve, SlipCompare
    sky/                 # SkyScene, LampRoad, shader and colours
    quit/                # FirstRun, QuitSetup, RoadmapView, NightRoad, StepSheet, UrgeWave, SlipDialog, MorningMoment
    OnboardingView.tsx   # Classic setup for people who only want habits (+ onboarding/ steps & DeepCalibrationModal)
    TodayView.tsx        # Daily habit path, HabitSessionPlayer, quick stats
    SystemsView.tsx      # Progressive habit systems browser & activation
    FocusView.tsx        # Deep-work timer chamber (+ FloatingFocusBar)
    UrgeSosView.tsx      # Rewire hub mounting the 26s RewireCinemaFilm & urge logs
    InterceptView.tsx    # Direct /intercept pause gate
    MissionsView.tsx     # Side missions, XP/coin rewards, Save Shield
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
| `/roadmap`, `/quit`, `/road` | `RoadmapView` | The quit plan, or the picker when there is none |
| `/more` | `MoreView` | List of all other screens |
| `/systems` | `SystemsView` | Progressive habit systems |
| `/focus` | `FocusView` | Deep-work timer & soundscapes |
| `/rewire`, `/sos`, `/urge`, `/urge-sos` | `UrgeSosView` | Urge help: the wave, Rewire film, quick log |
| `/intercept` | `InterceptView` | Direct pause-gate deep link (bypasses login/onboarding) |
| `/missions` | `MissionsView` | Optional side missions, XP, and coins |
| `/voice` | `VoiceJournalView` | Written notes & private voice memos |
| `/progress` | `ProgressView` | Elo trend, heatmap & habit catalog |
| `/guardrails` | `GuardrailsView` | Akrasia rules, Inn Mode & Micro-Suck graduation |
| `/profile` | `ProfileView` | Profile Studio, Friends Hub & DMs |
| `/honor` | `HonorScoreView` | Consistency score |
| `/settings` | `SettingsView` | Theme, reminders, account sync & export |
| `/welcome` or `/landing` | `LandingView` | Landing page, also shown to new visitors on every path |

## 7. Performance & Verification

- **Code splitting:** heavy views are lazy-loaded.
- **Checks:** `npm test`, `npm run lint` and `npm run build` also run in GitHub Actions on every pull request.
