---
description: EloHabit workflow, UI/copy restraint, and architecture guardrails
---

# EloHabit Project Rules

## Git & Verification
- After every completed task, run `npm run lint && npm test && npm run build`.
- Once checks pass, **always commit the changes** with a concise conventional message (`git add -A && git commit -m "..."`) without waiting to be asked.
- Report the commit hash and exact lint/test/build results. Do not push to a remote unless asked.

## UI & Copy
- Use simple, plain English. No jargon or marketing fluff.
- Do not add non-actionable paragraphs, filler subtitles, or decorative eyebrows. Every visible element should serve an action or show useful live state.
- Match the restrained Midnight Lantern / Warm Dawn tokens. Avoid cartoonish or heavy 3D/glowing effects.
- Prefer GPU-composited `transform` and `opacity` animations; avoid runtime `filter: blur()` or large SVG `drop-shadow()` animations.

## Architecture & Privacy Invariants
- Never send `quitPlans`, `slipAutopsyPatches`, or `voiceNotes` transcripts to server AI endpoints (`api/assistant.ts`). Keep quit check-ins local.
- Do not change `api/_lib/models.ts` capability flags (`flamingo.canExecuteActions === false`, `comeback.canExecuteActions === true`).
- `Neuron` (`sos`) is the home screen (`/`). Keep `/roadmap` and `/intercept` (`/pause`) removed and redirecting to `/`.
- Keep the main top bar visible when `/ai` is open.
