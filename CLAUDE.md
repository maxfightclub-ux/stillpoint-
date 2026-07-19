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
- `lib/storage.ts` — versioned localStorage envelopes (`STORAGE_VERSION`), centralized keys, structural validation, and graceful recovery. BOOT classifies absent, malformed, valid, and unsupported-future bytes without write-back, including ID-addressed session records. The v4 sessions array is a backward-compatible read-only base; current sessions use stable-ID record keys, with permanent delete-wins per-ID or atomic batch tombstones so concurrent tabs cannot replace or resurrect one another's records. A deletion writes its tombstone before removing the record from the screen; failed writes leave the record visible and retryable. Different session IDs coexist; edits to the same ID and the single continuity slot are intentionally last-writer-wins. Keys begin with `stillpoint.sessions | session.* | sessionDeleted.* | sessionDeletedBatch.* | continuity | active | soundtrack`.
- `lib/heuristics.ts` — derived summaries only (Daily Closure, project rollups). House rule: return **types and thresholds, never scores or rates.**
- `lib/validation.ts` — deterministic vague-answer detection (no AI). `lib/bell.ts` (bonshō + half-bell), `lib/ambience.ts` (four synthesized soundscapes — brook / rain / night / pines — each built behind its own gain bus with a teardown handle so switching crossfades and never stacks; user volume scales under a fixed ceiling), `lib/mantras.ts` (Musashi/Dōgen/Suzuki), `lib/time.ts`, `types/index.ts` (full data model). `hooks/useNow.ts` — shared clock store (render must never call `Date.now()` directly; the react-hooks purity lint enforces this).
- `stillpoint.soundtrack` stores `{ enabled, scape, volume }`; a legacy plain boolean is still read. `continuity.returnAt` (optional) is the appointed return hour, set in the transition flow and shown on Home's parked card — an invitation, never a deadline.
- `lib/voice.ts` — the voice guide: a calm, slow male baritone that asks each ceremony question aloud via the browser's built-in Web Speech API (no assets, no network; voice chosen by heuristic in `pickBestVoice`, phrase-by-phrase zen cadence). **Off by default** — `stillpoint.voice` stores `{ enabled }` and the top-right Voice toggle opts in. The guide falls silent at the chamber door — the chamber stays the quietest screen.
- **One parked project.** `stillpoint.continuity` is a single slot: the current next physical action lives there and nowhere else. Promoting an open loop from the Project Scroll re-parks that loop's project — even if a different project was parked — and `returnAt` never carries across projects. This is deliberate; do not add a multi-parked model. Sessions group by stable `setup.projectId` (v4 schema; legacy records get `legacy:<exact-name>` ids), display names are not relational keys, and a thought carried during Project Transition is appended to the previous session as both prose (`whatRemainsOpen`) and a resolvable open loop.
- **The Return Path.** Resuming preserved work (parked card, scroll, history, Continue This Project) opens the short ceremony: 4 setup questions (evidence · duration · energy · clarity) instead of 10, and the abbreviated 4-step ritual (silence · vessel · breath · first action) instead of 9. Identity, priority, first movement, and the distraction plan carry forward and stand in view on Review — carried, never silent; readiness still demands an explicit answer ("Not measured" allowed). `SetupDraft.swift` and `active.swiftReturn` (both optional booleans, v4-compatible) keep the path refresh-safe; "Hold the full ceremony instead" and Back-and-edit reopen every question. A block that began as a return keeps its short ritual even after edits.
- **The invitation.** `nextInvitation()` in `lib/heuristics.ts` answers Home's question from the user's own declared priorities — derived on render, persisted nowhere, no scores or counts. With a parked project it names only *strictly more sacred* waiting work, as one quiet line beneath the card ("… also waits — Turn to it instead"); with nothing parked it offers the most sacred project's preserved next action as the primary doorway ("Return to the Work"), ties going to the most recently touched. It never nags: equal-or-lesser work stays silent, and the parked slot always keeps the primary place.
- Screens: `home/ session/ ritual/ chamber/ closure/ history/ projects/ daily/ transition/`. Primitives: `ui/`. Art: `zen/` (Enso, ZenScene ink horizon, Mantra). Public art: `public/samurai-meditation.png`.

## Design guardrails (a red team enforces these — honor them)

**Forbidden:** streaks, points, badges, rewards, confetti, leaderboards, motivational-dashboard styling, elaborate analytics charts, any metric that scores/shames a self-report. The chamber is the quietest screen — it may gain at most one optional, off-by-default element. Never trap or pressure the user out of a block; the Home button confirms before discarding a live block. Any "count" or "rate" is guilty until proven innocent.

**Aesthetic:** dark forest-green zen; parchment/ink/jade/bronze/clay tokens (see `app/globals.css` `@theme`); serif headings, sans labels; sumi-e inline SVG; enso motif; drifting-mist horizon that keeps the real hour (frozen in-chamber).

## Verifying UI changes

Start the dev server, exercise the actual flow in the browser (the preview tools can drive it), check the console for errors, test narrow-mobile + reduced-motion, then run lint/tsc/build. **The preview cannot play audio** — verify sound by confirming the AudioContext reaches `running`/`suspended` state, not by listening.

## Deferred ideas (vetted, not yet built)

- **Weekly Hansei reflection ceremony** — must avoid an implicit 7-day denominator (reads as a streak) and must persist drafts (refresh-safe).

Built from this list: alternative soundscapes with volume (2026-07), appointed-hour return time on the parked card (2026-07).

Rejected by red team (do not resurrect without a new case): exit-friction gates, streak-like "return records," ink-record art that scores self-reports, posture takeovers after distraction captures, per-block if-then essay requirements.

## Git

Branch off `main` before committing only when asked. Commit messages: imperative subject + a body explaining the *why*; end with the `Co-Authored-By: Claude` trailer. Never commit a broken build.
