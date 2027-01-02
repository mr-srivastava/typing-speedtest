# Contributing to Octane Type

## Set up

You need Node.js 24 and pnpm 11.

```bash
pnpm install
```

```bash
pnpm dev
```

The app runs at [localhost:3000](http://localhost:3000). Use a window at least
768px wide, or you'll get the phone view.

## Commands

| Command             | What it does                        |
| ------------------- | ----------------------------------- |
| `pnpm dev`          | Start the development server        |
| `pnpm build`        | Create a production build           |
| `pnpm start`        | Serve the production build          |
| `pnpm test`         | Run all tests once                  |
| `pnpm test:watch`   | Run tests as you edit               |
| `pnpm typecheck`    | Check types                         |
| `pnpm lint`         | Lint with oxlint (`lint:fix` fixes) |
| `pnpm format`       | Format with oxfmt                   |
| `pnpm format:check` | Check formatting                    |

## Before you open a pull request

Run `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and
`pnpm build`.

Tests cover the domain logic, not the screens. If you change a screen, try it in
a browser and say what you tried.

## Where to read next

- [docs/architecture.md](docs/architecture.md): how the app works, what each
  module owns and how data is stored.
- [AGENTS.md](AGENTS.md): the rules a change must keep. They apply to people as
  much as to coding agents.
