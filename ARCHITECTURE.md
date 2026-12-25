# EloHabit v2 — Architecture

Single source of truth for API routing, authentication, permissions, Supabase storage, local caching, and Circadian theming.

## 1. Runtime & API Routing (`server.ts`)

`server.ts` is the sole Node/Express server entrypoint (port `3000`, `"dev": "tsx server.ts"`, `"start": "node server.ts"`).

| Route | Auth | Purpose |
| --- | --- | --- |
| `POST /api/onboarding` | Server-side `GEMINI_API_KEY` | Sends explicit onboarding answers + catalog summary to Gemini and returns validated starting Elo, focus line, and habit IDs. Rate-limited per IP (20/min) with 8s timeout. |
| `GET /api/export-source` | Google OAuth Bearer token (verified via `tokeninfo` + `aud`/`azp` + Drive scope) | Returns allowed project source files for opt-in user-owned Google Drive code snapshots. |
| `*` (dev) | None | Vite middleware (`appType: 'spa'`). |
| `*` (prod) | None | Serves `dist/` static assets with SPA fallback to `index.html` (supports direct deep links like `/intercept`, `/guardrails`, `/honor`). |

Security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`, and `Cache-Control: no-store` on `/api`) are applied to all responses.

## 2. Authentication, Permissions & Supabase Cloud Storage

### Auth & Roles (`src/lib/supabase.ts`, `src/hooks/useAuth.ts`, `src/services/permissions.ts`)
- **Google OAuth via Supabase Auth** (PKCE flow) powers member sign-in (`signInWithOAuth({ provider: 'google' })`).
- **Guest Mode** (`elohabit.guest.v1`) allows instant local exploration with centralized, clearly communicated limits:
  - No cloud sync, private voice audio recording/upload, Akrasia locked rules, Inn Mode rest days, custom catalog import/export, Drive backup, 50/10 & 90/20 focus presets, Strict Mode, NSDR dock, or proof-of-work share cards.
  - Up to **3 habit additions** (`GUEST_MAX_ACTIVE_HABITS`) and **3 written notes** (`GUEST_MAX_WRITTEN_NOTES`).
  - First-time Google sign-in migrates the user's current local state seamlessly into Supabase.

### Supabase Postgres & Private Storage (`supabase/schema.sql`, `src/services/supabaseSync.ts`)
- 14 normalized tables in `public`, **all protected by RLS (`TO authenticated`, `(select auth.uid()) = user_id`, zero `anon` grants)**:
  - `profiles`, `user_habits`, `custom_catalog_habits`, `daily_logs`, `day_history`, `elo_series`, `focus_sessions`, `urge_events`, `slip_logs`, `akrasia_rules`, `akrasia_pending_changes`, `ship_logs`, `failure_resumes`, `voice_notes`.
- Private Storage bucket `voice-notes` (15 MB limit, audio MIME allowlist) with owner-folder RLS (`storage.foldername(name)[1] = (select auth.uid())::text`).
- Debounced (600 ms) JSON-fingerprinted background sync (`pushStateToSupabase`), hydrated once per authenticated user (`loadStateFromSupabase`) before pushing.

### Local Cache & Optional Google Drive
- `elohabit.state.v2` — compact schema-versioned `UserState` (`schemaVersion: 2`) with idempotent `migrateV1ToV2(raw)`.
- `elohabit.catalog.v1` — split custom habit catalog (omitted when using the bundled default 100-habit catalog).
- `elohabit.guest.v1` — guest acknowledgment flag.
- `elohabit.urgeEvents.v2`, `elohabit.urgeSettings.v2`, `elohabit.urgeReminder.v2` — local urge-interceptor logs/escalation state.
- `elohabit.haptics.v1` — haptics preference.
- IndexedDB (`elohabit.voice.v1`) — local audio cache backing Supabase Storage playback.
- `firebase-applet-config.json` — client-side only for optional, user-owned Google Drive backup (`drive.file` scope).

## 3. Folder Layout

```text
supabase/
  schema.sql             # Normalized Postgres schema, owner-only RLS, voice-notes bucket policies
src/
  lib/
    supabase.ts          # Singleton Supabase client & Google OAuth helpers
  styles/
    tokens.css           # 3-theme Circadian semantic tokens (daylight | dusk | monk)
    base.css             # Reset, typography, surface helpers, reduced-motion & focus-visible
    animations.css       # Compositor-only GPU animations
  types.ts               # Schema v2 domain types (UserState, SyncStatus, OnboardingMeta, etc.)
  engine/
    eloEngine.ts         # Elo v2 rollover (applyDailyRolloverV2), EMA Honor, Flow Surge, Micro-Suck, Inn Mode
    akrasiaEngine.ts     # 7-day cooling queue for locked commitments
  data/
    dailyHabits.json     # Default 100-habit catalog
    habitsCatalog.ts     # Validation, tier enforcement, and CURATED_HABIT_PACKS
  services/
    permissions.ts       # Centralized AuthRole & PermissionKey matrix
    supabaseSync.ts      # Normalized cloud hydration, fingerprinted sync, voice Storage helpers
    storage.ts           # Validated localStorage persistence & migrateV1ToV2()
    ritualService.ts     # Sacred Bookends, Morning/Shutdown rituals, Ship Log, Failure Resume
    urgeService.ts       # Escalating friction, urge events, daily telemetry
    focusService.ts      # Ultradian presets, gap rests, bout cap
    focusAudio.ts        # Web Audio brown/pink/beta/gamma/theta synthesizer w/ buffer caching & fade-out
    voiceDb.ts           # Local IndexedDB audio blob store
    aiOnboarding.ts      # /api/onboarding client, deterministic fallback, Blueprint 6-pack
    googleDrive.ts       # Optional Drive API helper (drive.file scope, paginated, concurrent uploads)
  hooks/
    useAuth.ts           # Supabase Auth session + Guest mode lifecycle
    useCircadianTheme.ts # Circadian phase calculator w/ date-scoped shutdownDuskDate
    useCountdown.ts      # Drift-free deadline countdown timer
    usePrefersReducedMotion.ts
    useTiltPress.ts
  components/
    ui/Modal.tsx         # Shared accessible portal modal (Escape, Tab trap, scroll lock)
    ui/FeatureGate.tsx   # Guest-to-Google upgrade prompt + GoogleGlyph
    Navigation.tsx       # Grouped 244px desktop sidebar + account/sync card + mobile dock
    AuthLandingView.tsx  # Clean Google sign-in + Continue as Guest entry screen
    TodayView.tsx        # Telemetry, yesterday's inbox, Morning priorities, Micro-Suck rater, Ship Log
    GuardrailsView.tsx   # Akrasia locked rules, Inn Mode rest scheduler, Micro-Suck graduation
    FocusView.tsx        # Deep-work chamber (15/5 & 25/5 guest; 50/10, 90/20, Strict, NSDR member)
    UrgeSosView.tsx      # 90s urge-surfing wave & unified urgeService outcome logging
    InterceptView.tsx    # Direct /intercept pause gate syncing Failure-Resume lines
    VoiceJournalView.tsx # Text notes (guest cap 3) & private cloud voice memos (Supabase Storage)
    ProgressView.tsx     # Keyboard-navigable Elo chart, heatmap, Flow Surge badges, curated packs
    ProfileView.tsx      # Account status, Honor ring preview, identity experiment, Deep Calibration
    HonorScoreView.tsx   # Elo v2 EMA Honor water-ring view
    SettingsView.tsx     # Account & Supabase sync, Circadian theme, catalog import, Drive backup
    onboarding/
      DeepCalibrationModal.tsx # Wires Steps 1-3 (Reality Mirror, Chronotype, Identity Reframe)
```

## 4. Routing

- `/` or `/today` — Today plan
- `/focus` — Focus chamber & NSDR dock
- `/sos` — Urge SOS
- `/voice` — Voice & text journal
- `/progress` — Progress, curated packs & habit catalog
- `/guardrails` — Akrasia locked rules, Inn Mode rest & Micro-Suck tracker
- `/profile` — Profile & Deep Calibration
- `/honor` — Dedicated Honor Score water-ring view
- `/settings` — Account, Supabase sync, Circadian controls & backups
- `/intercept` — Direct pause-gate deep link (accessible before login/onboarding)
