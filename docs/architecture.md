# How Octane Type works

A Next.js 16 (App Router) and React 19 app with one page and no backend. The test
runs in the browser and everything it saves goes to `localStorage`.

## Layers

```
src/app/       Routes. The single page renders TestScreen.
src/features/  Screens: home, typing-test, metrics.
src/modules/   Domain logic: typing-test, session, metrics.
src/shared/    UI, layout and helpers with no knowledge of the app.
```

Imports point one way: `app → features → modules → shared`. Lint enforces two
parts of this: `modules/` cannot import `features/`, and `shared/` cannot import
`features/` or `modules/`. The rest is convention. `typing-test/TestScreen.tsx`
composes the `home` and `metrics` screens.

## One test, start to finish

1. `TestScreen` loads the saved settings and creates a typing test.
2. The typing test loads a passage and waits.
3. Each change to the typing box is sent in as the whole input value.
4. The test lines it up with the passage, logs the keystrokes and runs the clock.
5. When the test ends it builds a snapshot: measurements, score and settings.
6. `buildTestSession` turns the snapshot into a record, which is saved and shown.

## Typing test (`modules/typing-test`)

| File                                                            | Owns                                               |
| --------------------------------------------------------------- | -------------------------------------------------- |
| `typing-test-machine.ts`                                        | Phases, timing and settings (xstate)               |
| `create-typing-test.ts`                                         | The `TypingTest` interface around the machine      |
| `alignment.ts`                                                  | Which passage character each typed character meets |
| `event-log.ts`                                                  | Timestamped keystrokes, from input changes         |
| `measure.ts`                                                    | Every per-test number                              |
| `scoring.ts`, `result.ts`                                       | The final score                                    |
| `analytics.ts`                                                  | Numbers shown while typing                         |
| `text-provider.ts`, `generate-reference-text.ts`, `word-lists/` | The passage                                        |

`index.ts` is the module's public surface.

The phases are `loading → idle → active → finished`, or `error` if the passage
fails to load. The settings cannot be changed from the screen once typing starts.

### Timing

The test runs its own clock from the first key. Durations come from the system
clock, not from counting ticks. A timed test ends at its real deadline and drops
keys that arrive after it. A word-count test runs until the passage is done, so
idle time counts. Scores use at least one second.

A timed test asks for more words when fewer than 200 characters are left.

### Alignment and finishing

Each key is matched using only the keys before it, so later typing never changes
how earlier text was marked.

- A forgotten space is marked as missed and typing carries on.
- A space typed where a letter was due is one mistake and doesn't move the
  cursor.
- Anything else is matched character by character. A forgotten letter therefore
  shifts what follows.

A word-count test ends when the last word is correct, or on a space after a
mistake in it.

### Numbers

- **WPM:** correct characters in the final text ÷ 5 ÷ minutes.
- **Raw WPM:** all typed characters ÷ 5 ÷ minutes.
- **Accuracy:** correct keystrokes ÷ all keystrokes, so fixed typos count.
- **Consistency** ("pace stability"): how little raw WPM varies between seconds,
  from 0 to 100.
- **Corrections:** one per delete, however many characters it removed.

The typing box ignores paste, drop, Enter, undo and text selection, because each
would change the input in ways that aren't typing.

## Metrics (`modules/metrics`)

- `build-test-session.ts` copies a finished snapshot into the record to save.
- `scores.ts` compares a test with the other recent tests that share its
  settings. Scores stay neutral until there are three. WPM is "fair" down to 10%
  below average and accuracy down to 3 points below.
- `coaching.ts` picks one tip, in this order: uncorrected mistakes, a pace that
  drops (tests of 6 seconds or more), a weak key (5 or more presses and under 92%
  accuracy), many corrections.

## Storage (`modules/session`)

| Key                          | Holds                                           |
| ---------------------------- | ----------------------------------------------- |
| `octane-type-history`        | The 30 most recent tests and lifetime totals    |
| `octane-type-history-backup` | The last history text that couldn't all be read |
| `octane-type-last-session`   | The old format, read until the new key exists   |
| `octane-type-settings`       | The last test settings                          |

The theme is stored separately by `next-themes`.

`schema.ts` is the source of the stored types. The old key is never written. `session-store.ts` is the
interface, with a `localStorage` adapter and an in-memory one.

History is never thrown away because part of it is bad:

- `read-history.ts` keeps every record it can read and rebuilds unreadable totals
  from them.
- Before writing over text it couldn't fully read, the adapter copies it to the
  backup key. If that copy fails, it doesn't overwrite.
- Each save rereads storage first, so two tabs don't erase each other's tests.
- A record holds at most 600 chart points; longer tests are merged down.

### Changing a stored shape

- A new required field in a saved test makes every older test unreadable. Make it
  optional or give it a default.
- A new required setting resets everyone's settings. Give it a default.
- Settings only accept the offered lengths, so a new length must be added to the
  presets in `config.ts`.

## Screens (`features/`)

`typing-test-react.tsx` connects the typing test to React. `TestPanel` reads the
live state, while the provider only listens for a finished test, so typing
doesn't re-render the whole screen.

Below the `md` breakpoint (768px) `TestScreen` shows a notice and the saved
progress instead of the test. Stats and charts are loaded only when needed. The
charts in `shared/ui/charts/` are vendored from bklit and left out of lint.
