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

Read [docs/architecture.md](docs/architecture.md) before changing the typing
test, the metrics or storage. Update it in the same change when behaviour there
changes, and update `README.md` when what a user can do changes.

Octane Type is a Next.js 16 (App Router) + React 19 typing speed test with one
route and no backend. Imports point one way:
`app → features → modules → shared`. `modules/` takes only `shared/lib` from
`shared/`. Lint (`.oxlintrc.json`) stops `modules/` importing `features/`, and
`shared/` importing `features/` or `modules/`; the rest is up to you.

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

### Rules to keep

- Phases, timing and settings belong to the typing-test machine. Don't add React
  state, intervals or ticks for them.
- `alignment.ts` is the only place that compares typed text with the passage.
  Never compare `input[i]` with it elsewhere.
- `measure.ts` works out per-test numbers. Saving a test only copies them.
- `modules/metrics` owns what accuracy means, how a number is scored and which
  key is weak. Screens must not work these out themselves.
- Never delete history that cannot be read, and never write the old
  `octane-type-last-session` key.
- A new stored field must be optional or have a default, or older data stops
  being read.
- Prefer importing from `src/modules/typing-test/index.ts` over its files.

### Colors and drawings

The violet brand color (`primary`) never judges a number; `good`, `fair` and `low` only do that (and `low` marks errors). `src/shared/ui/illustrations/` holds static SVG drawings colored by the theme.

## Testing

Tests are colocated with source as `*.test.ts`/`*.spec.ts`. Coverage is concentrated in `modules/` domain logic and a few `features/*-utils.ts` helpers; UI components themselves are not unit tested, so say which screen changes you tried in a browser and which you did not.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
