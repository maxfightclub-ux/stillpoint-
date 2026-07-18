<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# StillPoint — agent instructions

StillPoint is a local-first **deep-work ritual** app: choose the work → define a visible result and first physical action → prepare the mind → enter a distraction-protected chamber → capture distractions without obeying them → close honestly → preserve the next action. Read `CLAUDE.md` for the full architecture map — everything there applies to you too. This file is the binding summary.

## The soul (protect it in any review or change)

> Ritual lowers noise. Clarity lowers friction. Constraint protects attention. Closure protects the next block.
> **Evidence over intention. Honest records. Never shame the user.**

## Hard constraints

- **Stack:** Next.js App Router + React + TypeScript + Tailwind v4. **localStorage only.** Do NOT add: backend, API routes, database, auth, accounts, cloud sync, AI calls, analytics, or heavy state libraries. **No external assets or network at runtime** — all art is inline SVG, all sound is Web Audio synthesis.
- **Forbidden by standing red-team ruling:** streaks, points, badges, rewards, confetti, leaderboards, motivational-dashboard styling, elaborate analytics charts, any metric that scores or shames a self-report. Any "count" or "rate" is guilty until proven innocent.
- **The chamber is the quietest screen.** It may gain at most one optional, off-by-default element. Never trap or pressure the user out of a block.
- **One parked project is deliberate** (`stillpoint.continuity` is a single slot). Do not add a multi-parked model.
- **No silent data.** Ratings begin unset; "Not measured" is stored as `null` and rendered as text, never as a stand-in number. Values carried forward on the Return Path must stay visible on the Review screen.
- Rejected ideas — do not resurrect without a new case: exit-friction gates, streak-like "return records," ink-record art that scores self-reports, posture takeovers after distraction captures, per-block if-then essay requirements.
- The voice guide (`lib/voice.ts`) is intentionally kill-switched (`VOICE_GUIDE_ENABLED = false`); leave it off.

## Architecture invariants

- One reducer owns the whole cycle (`hooks/useSessionMachine.ts`); phase changes validate against `lib/phases.ts`. `GO_HOME` and `BOOT` intentionally bypass the map.
- The countdown derives from timestamps (`hooks/useChamberTimer.ts`), never a ticking counter. Render must never call `Date.now()` (react-hooks purity lint enforces this); read clocks via `hooks/useNow.ts` or in event handlers, and never set state directly inside an effect.
- `lib/storage.ts`: versioned envelopes (`STORAGE_VERSION` = 4), migration chain v1→v4, defensive validation — malformed data recovers to safe defaults, never wholesale deletion. Sessions key on stable `setup.projectId`; display names are not relational keys.
- Setup and closure ceremonies persist drafts on every change (refresh-safe); drafts clear on submit/cancel/home and must never resurrect. The "Continue for 3 Minutes" recovery adds exactly 180 s, idempotent per decision id.
- `lib/heuristics.ts` house rule: derived summaries return **types and thresholds, never scores or rates**; nothing derived is persisted.

## Verification (all must pass before any commit)

```
npm test          # vitest — 128 tests
npm run lint      # eslint, zero warnings
npx tsc --noEmit
npm run build
```

Then exercise the real flow in a browser (`npm run dev -- -p 3002`): data is per-origin localStorage, so use one origin; test narrow mobile (390×844) and check the console. The preview cannot play audio — verify sound via AudioContext state, not by listening.

## Aesthetic

Dark forest-green zen; parchment/ink/jade/bronze/clay tokens (`app/globals.css` `@theme`); serif headings, sans labels; sumi-e inline SVG; enso motif; calm animation only. Copy is quiet and ceremonial — no hype, no exclamation points.
