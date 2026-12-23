# EloHabit v2 — Architecture

Single source of truth for API routing, persistence, authentication, and theming.

## 1. Runtime & API Routing (`server.ts`)

`server.ts` is the sole Node/Express server entrypoint (port `3000`, `"dev": "tsx server.ts"`, `"start": "node server.ts"`).

| Route | Auth | Purpose |
| --- | --- | --- |
| `POST /api/onboarding` | Server-side `GEMINI_API_KEY` | Sends explicit onboarding answers + catalog summary to Gemini (`gemini-helium`) and returns validated starting Elo, focus line, and habit IDs. |
| `GET /api/export-source` | Google OAuth Bearer token (verified via `tokeninfo`) | Returns allowed project source files for opt-in user-owned Google Drive code snapshots. |
| `*` (dev) | None | Vite middleware (`appType: 'spa'`). |
| `*` (prod) | None | Serves `dist/` static assets with SPA fallback to `index.html` (supports direct deep links like `/intercept`). |

No third-party analytics, ad SDKs, or telemetry scripts are bundled.

## 2. Persistence vs. Firebase Config (`firebase-applet-config.json`)

- **No Firestore database is used.** `firebase-applet-config.json` exists strictly for client-side **Firebase Authentication** inside `src/services/googleDrive.ts` (`signInWithPopup` + `GoogleAuthProvider`) to obtain a short-lived, **in-memory only** Google Drive OAuth access token.
- All personal habit state, Elo/Honor history, circadian preferences, focus session counts, and urge logs are stored **locally** on the user's device:
  - `elohabit.state.v2` — compact schema-versioned `UserState` (`schemaVersion: 2`). Reads seamlessly from legacy `elohabit.state.v1` and runs idempotent `migrateV1ToV2(raw)`.
  - `elohabit.catalog.v1` — split custom habit catalog (omitted when using the bundled default catalog so daily check-off writes stay tiny).
  - IndexedDB (`elohabit.voice.v1`) — local-only audio blobs for voice reflections (`src/services/voiceDb.ts`).
- Cloud sync to Google Drive is strictly **opt-in** and user-owned inside Settings.

## 3. Folder Layout

```text
src/
  styles/
    tokens.css        # 3-theme Circadian semantic CSS custom properties (daylight | dusk | monk)
    base.css          # Reset, typography, surface helpers, reduced-motion baseline
    animations.css    # Compositor-only GPU animations (flips, digit rolls, shields, wave ring)
  index.css           # Tailwind v4 entrypoint importing styles/*
  types.ts            # Schema v2 domain types (UserState, CircadianPrefs, UrgeLog, VoiceNote, etc.)
  engine/
    eloEngine.ts      # Pure Elo, Honor, Save, Warmup, and rollover math (unit-tested)
  data/
    dailyHabits.json  # Default 100-habit catalog
    habitsCatalog.ts  # Schema normalization & validation (unit-tested)
  services/
    storage.ts        # Schema v2 localStorage persistence & idempotent migrateV1ToV2()
    voiceDb.ts        # Local IndexedDB blob store for voice journal recordings
    aiOnboarding.ts   # Calls POST /api/onboarding with deterministic local fallback
    googleDrive.ts    # Client-side Firebase Google Auth + Drive API helper
  hooks/
    useCircadianTheme.ts  # Biological phase calculator & Daylight/Dusk/Monk theme controller
    useTiltPress.ts       # Pointer-down CSS variable tilt (respects prefers-reduced-motion)
  components/
    Navigation.tsx    # Responsive 5-tab bar (mobile) / slim left rail (desktop) + HUD SOS trigger
    HudBar.tsx        # Today summary hero card, segmented progress ring, 7-day rhythm strip
    TodayView.tsx     # Timeline-grouped daily plan & Surprise extra
    FocusView.tsx     # Calm deep-work timer with synthesized Web Audio bell & Stopping Cue
    UrgeSosView.tsx   # Urge-surfing 90s wave timer, 4-2-6 breath pacer, grounding & urge log
    VoiceJournalView.tsx # Local-only voice/text reflection journal (IndexedDB)
    InterceptView.tsx # Direct /intercept deep-link pause gate
    ProgressView.tsx  # Elo history chart, 30-day heatmap, plan editor & catalog browser
    ProfileView.tsx   # Rating summary, Honor preview ring, circadian status
    HonorScoreView.tsx # Full Honor Score water-ring view
    SettingsView.tsx  # Circadian theme/schedule, backup JSON, Drive sync, test controls
```

## 4. Routing

Lightweight client-side routing supports both pathname and hash deep links without extra packages:

- `/` or `/today` — Today plan
- `/focus` — Focus timer
- `/sos` — Urge SOS
- `/voice` — Voice & text journal
- `/progress` — Progress & catalog
- `/profile` — Profile summary
- `/honor` — Dedicated Honor Score water-ring view
- `/settings` — Settings & Circadian controls
- `/intercept` — Direct pause-gate deep link (for iOS Shortcuts / browser redirects)
