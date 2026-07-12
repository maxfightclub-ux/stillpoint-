@AGENTS.md

# StillPoint

A local-first **deep-work ritual** app. Not a Pomodoro timer or to-do list — it guides one complete cognitive work cycle: choose the work → define a visible result and first physical action → prepare mind and body → enter a distraction-protected chamber → capture distractions without obeying them → close honestly → record evidence → preserve the next action → transition cleanly.

Governing creed (this is the app's soul — protect it):
> Ritual lowers noise. Clarity lowers friction. Constraint protects attention. Closure protects the next block.
> **Evidence over intention. Honest records. Never shame the user.**

## Running it

- **Dev (live reload):** `npm run dev -- -p 3002` → http://localhost:3002
- **Production (faster):** `npm run build && npm start -- -p 3002`
- **Checks before committing:** `npm run lint` and `npx tsc --noEmit` and `npm run build` must all pass.
- The dev server is a process that must be running; if the page won't load, it just needs restarting.
- **Port 3002 and the same browser matter:** all data lives in `localStorage`, keyed by origin. Switching port or browser = separate, empty data.

## Stack & hard constraints

Next.js App Router + React + TypeScript + Tailwind v4, **localStorage only**. Do **not** add: backend, API routes, database, auth, accounts, cloud sync, AI calls, analytics, or heavy state libraries. **No external assets or network at runtime** — all art is inline SVG, all sound is Web Audio synthesis. Accessible always (keyboard, visible focus, semantic labels, focus-trapped modals, reduced-motion, screen-reader status). Calm animation only.

## Architecture (where things live)

- `components/StillPointApp.tsx` — root; renders exactly one phase at a time; translates screen intents into machine actions.
- `hooks/useSessionMachine.ts` — **one reducer owns the whole cycle.** All phase changes validate against `lib/phases.ts` (`PHASE_TRANSITIONS`); illegal transitions are refused. `GO_HOME` and `BOOT` intentionally bypass the map.
- `hooks/useChamberTimer.ts` — countdown derived from timestamps (background/refresh-safe); never a ticking counter.
- `lib/storage.ts` — versioned localStorage envelopes (`STORAGE_VERSION`), centralized keys, structural validation, graceful recovery, v1→v2 migration. Keys: `stillpoint.sessions | continuity | active | soundtrack`.
- `lib/heuristics.ts` — derived summaries only (Daily Closure, project rollups). House rule: return **types and thresholds, never scores or rates.**
- `lib/validation.ts` — deterministic vague-answer detection (no AI). `lib/bell.ts` (bonshō + half-bell), `lib/ambience.ts` (brook = bubble synthesis + birds), `lib/mantras.ts` (Musashi/Dōgen/Suzuki), `lib/time.ts`, `types/index.ts` (full data model).
- Screens: `home/ session/ ritual/ chamber/ closure/ history/ projects/ daily/ transition/`. Primitives: `ui/`. Art: `zen/` (Enso, ZenScene ink horizon, Mantra). Public art: `public/samurai-meditation.png`.

## Design guardrails (a red team enforces these — honor them)

**Forbidden:** streaks, points, badges, rewards, confetti, leaderboards, motivational-dashboard styling, elaborate analytics charts, any metric that scores/shames a self-report. The chamber is the quietest screen — it may gain at most one optional, off-by-default element. Never trap or pressure the user out of a block; the Home button confirms before discarding a live block. Any "count" or "rate" is guilty until proven innocent.

**Aesthetic:** dark forest-green zen; parchment/ink/jade/bronze/clay tokens (see `app/globals.css` `@theme`); serif headings, sans labels; sumi-e inline SVG; enso motif; drifting-mist horizon that keeps the real hour (frozen in-chamber).

## Verifying UI changes

Start the dev server, exercise the actual flow in the browser (the preview tools can drive it), check the console for errors, test narrow-mobile + reduced-motion, then run lint/tsc/build. **The preview cannot play audio** — verify sound by confirming the AudioContext reaches `running`/`suspended` state, not by listening.

## Deferred ideas (vetted, not yet built)

- **Weekly Hansei reflection ceremony** — must avoid an implicit 7-day denominator (reads as a streak) and must persist drafts (refresh-safe).
- **Alternative soundscapes** (rain / night / pines) with volume — keep one-click mute; rebuild `ambience.ts` to store node refs for teardown.
- **Appointed-hour return time** folded into the existing parked-project card (don't add a parallel storage key; reconcile like `continuity`).

Rejected by red team (do not resurrect without a new case): exit-friction gates, streak-like "return records," ink-record art that scores self-reports, posture takeovers after distraction captures, per-block if-then essay requirements.

## Git

Branch off `main` before committing only when asked. Commit messages: imperative subject + a body explaining the *why*; end with the `Co-Authored-By: Claude` trailer. Never commit a broken build.
