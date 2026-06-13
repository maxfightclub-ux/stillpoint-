# StillPoint

A guided deep-work ritual system. Not a Pomodoro timer, not a to-do list —
StillPoint walks you through one complete cognitive work cycle:

1. Choose the highest-priority task.
2. Define a concrete visible result ("done looks like").
3. Define the first physical action.
4. Prepare the workspace and nervous system (preparation ritual with guided breathing).
5. Enter a distraction-protected Work Chamber.
6. Capture distractions without immediately obeying them.
7. Finish or end the block honestly.
8. Record what was produced.
9. Preserve the next physical action.
10. Transition cleanly without attention residue.

> Ritual lowers noise. Clarity lowers friction. Constraint protects attention.
> Closure protects the next block.

## Running

```bash
npm install
npm run dev     # development server
npm run build   # production build
npm run lint    # eslint
```

## Architecture

- **`app/`** — Next.js App Router shell; the whole app is a single local-first page.
- **`components/StillPointApp.tsx`** — root; renders exactly one phase at a time.
- **`hooks/useSessionMachine.ts`** — one reducer owns the work cycle; every phase
  change is validated against the transition map in `lib/phases.ts`.
- **`hooks/useChamberTimer.ts`** — countdown derived from timestamps, so it stays
  accurate when the tab is backgrounded or the page is refreshed.
- **`lib/storage.ts`** — versioned localStorage envelopes, centralized keys,
  structural validation, graceful recovery from malformed data.
- **`lib/validation.ts`** — deterministic local detection of vague
  "done looks like" / "next physical action" statements. No AI.
- **`lib/heuristics.ts`** — Daily Closure summary. Best Block = highest attention
  quality; ties → fewer obeyed distractions, then more minutes worked.
- **`types/`** — the full data model (sessions, distraction logs, blocking
  events, continuity, active-session state).

## Data & privacy

Everything is stored in the browser's localStorage under `stillpoint.*` keys in
a versioned format. There is no backend, no account, no sync, no analytics.

An in-flight session (including the running timer) is persisted continuously,
so an accidental refresh returns you to the same phase with the correct
remaining time.
