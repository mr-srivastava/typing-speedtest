# AGENTS.md

Guidance for AI coding agents working in this repository.

## Commands

```bash
pnpm dev             # start dev server (http://localhost:3000)
pnpm build           # production build
pnpm typecheck       # tsc --noEmit
pnpm lint            # oxlint .
pnpm lint:fix        # oxlint . --fix
pnpm format          # oxfmt
pnpm format:check    # oxfmt --check
pnpm test            # vitest run (all tests, once)
pnpm test:watch      # vitest watch mode
```

Run a single test file: `pnpm test src/modules/typing-test/scoring.test.ts` (or `pnpm test:watch <path>` to iterate). Vitest runs in a `node` environment with the `@` alias resolved to `src/`.

## Architecture

Octane Type is a Next.js 16 (App Router) + React 19 typing speed test. The codebase is organized into three strictly layered directories under `src/`, enforced by `oxlint`'s `no-restricted-imports` rule (see `.oxlintrc.json`):

```
app/       Next.js routes only, thin, delegates to features
features/  Screen-level UI composition (one feature must not import another feature)
modules/   Domain logic, no UI (typing-test engine, session persistence, metrics)
shared/    Reusable UI/layout/lib, no upward imports
```

Import direction is one-way: `app → features → modules → shared`. `modules/` may only import from `shared/lib`; `shared/` may not import from `features/` or `modules/` at all. This fails lint, not just review, so check `.oxlintrc.json` overrides before adding a new cross-layer import.

There is a single route (`src/app/page.tsx`) that renders `TestScreen` directly. There is no separate `/octane` page anymore (older docs or history may still reference one; it got folded into the home page).

### Device support

Octane Type is a physical-keyboard typing test. Keep the test available only at
the `md` breakpoint and above unless the user explicitly changes that product
decision.

- Below `md`, `TestScreen` renders `MobileDesktopNotice` instead of the
  interactive test surface.
- Mobile shows the progress saved on that device as the WPM and accuracy cards.
  It does not show the test, its settings, or per-key detail.
- Don't autofocus the hidden typing input on mobile. `TypingSurface` focuses it
  without checking, so keep it unrendered below `md`, which prevents the software
  keyboard from opening.

### Typing test core

The test itself is a state machine, not ad-hoc React state:

- `src/modules/typing-test/typing-test-machine.ts` is the xstate state machine (`loading → idle → active → finished`, or `error`) and the source of truth for phase transitions and timing. It runs its own clock from the first key, so callers never send ticks, and a timed test ends at its real deadline.
- `src/modules/typing-test/create-typing-test.ts` wraps the machine behind the `TypingTest` interface.
- `src/features/typing-test/typing-test-react.tsx` is the React context/provider (`TypingTestProvider`, `useTypingTestState`, `useTypingTestPhase`, `useTypingTestActions`) that bridges the machine into components. `TestScreen.tsx` composes this provider with `TestPanel` (toolbar, timer, `TypingSurface`) and the results flow.
- `src/modules/typing-test/alignment.ts` lines typed text up with the passage (`alignInput`). Marking, cursor, word counts, completion and the keystroke log all come from it, so never compare `input[i]` with the passage elsewhere.
- `src/modules/typing-test/measure.ts` works out every per-test number (counts, per-second series, consistency, per-key data, mistakes). Saving a test only copies them.
- `src/modules/typing-test/analytics.ts` derives live WPM/analytics while typing.
- `src/modules/typing-test/scoring.ts` / `result.ts` turn a finished snapshot into a `TypingTestResult`.
- `src/modules/typing-test/index.ts` is the module's public surface. Prefer importing from there over deep-importing individual files.

### Session & metrics

- `src/modules/session/` persists the 30 most recent tests and lifetime totals. `session-provider.tsx` + `use-session.ts` expose `useSession()`; storage sits behind an adapter interface (`adapters/local-storage.ts`, `adapters/in-memory.ts` for tests). `settings.ts` remembers the last test settings; while the test is on screen the typing test holds them. `schema.ts` is the source of the stored types, and `read-history.ts` reads old and partly broken history. Never delete history that cannot be read: the local storage adapter backs it up first, and never writes the old `octane-type-last-session` key.
- `src/modules/metrics/build-test-session.ts` converts a finished typing-test snapshot into the session record. `scores.ts` owns what accuracy means (correct keystrokes out of all) and compares numbers with the user's average for the same settings (good / fair / low, neutral until 3 earlier tests). `coaching.ts` picks the weak key. Screens must not work these out themselves.
- `src/features/metrics/` renders results and stats in the page (`StatsPanel`, lazy-loaded via `next/dynamic` in `TestScreen.tsx`). Charts are bklit area charts, vendored in `src/shared/ui/charts/` and left out of lint.

### Colors and drawings

The violet brand color (`primary`) never judges a number; `good`, `fair` and `low` only do that (and `low` marks errors). `src/shared/ui/illustrations/` holds static SVG drawings colored by the theme.

### Word lists / reference text

`src/modules/typing-test/word-lists/` holds per-language word lists (`english.json` + loader); `text-provider.ts` and `generate-reference-text.ts` build the passage shown to the user.

## Testing

Tests are colocated with source as `*.test.ts`/`*.spec.ts`. Coverage is concentrated in `modules/` domain logic and a few `features/*-utils.ts` helpers; UI components themselves are not unit tested.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
