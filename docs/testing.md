# Testing

Besides the tests below, CI (`.github/workflows/ci.yml`) runs lint, check,
the tests and the spell check; `.github/workflows/fallow.yml` runs
`fallow audit` over the changed files (dead code, complexity, duplication
and the house rules in `fallow-rules.json`) and uploads the findings to
GitHub's code-scanning tab. Both run without secrets.

## Browser tests

`bunx varlock run -- bun run test:e2e` runs the Playwright specs in
`tests/e2e/` (`playwright.config.ts`) against the running dev server
(`E2E_BASE` for another) in Chromium, signed in as the Screenshot Bot
through `PREVIEW_AUTH_TOKEN` (the suite skips without it) with
`--use-fake-device-for-media-stream`, so the recorder, the looper and the
Studio record the fake microphone's beeps. The specs reach the engines
through the dev build's `window.__studio`, `__looper`, `__drums`,
`__piano`, `__metronome` and `__inputs` hooks, drive the device buttons by
their labels, and delete what they made through the app (the Studio's songs,
the recorder's idea). They are the only tests that run the Web Audio
engines and the pages, so coverage of `src/lib/audio` and the pages' markup
lives here, not in Vitest (a page's `load` can still have a unit test
beside it, as `src/routes/dashboard/+page.server.test.ts` does: the
helpers in `tests/helpers/fakeServerModules.ts` and
`tests/helpers/fakeRequestEvent.ts` give it a mocked data layer and
`locals` in the shape the hooks produce, and the loader is called with
`{ locals, url }` directly). One worker, as the specs share the bot's account; traces
of failures land in `.screenshots/e2e/`. Not part of CI, which has neither
a dev server nor the token.

**Through Swamp** (2026-12-04): `bunx varlock run -- swamp workflow run
browser-tests` runs the suite as the `browser-dev` behavior
(`extensions/behaviors/browser_tests.ts`, type `@kevin/browser-tests`;
`--input filter=<spec>` for part of it) and keeps each run as data: the
counts, every failed, flaky and skipped test with its first error or
skip reason, the duration, and the commit and whether the tree had
uncommitted changes, with the list reporter's log. Before it runs it
checks that the base answers and is a dev build (`/@vite/client`), so a
server that is down is one finding, not 66. Each test gets one retry; a
pass on the retry is recorded as flaky and does not fail the run, and
anything skipped does (a missing token skips everything). Its traces go
to `.screenshots/e2e-swamp/`, so a run by hand at the same time keeps
its own; the two still share the bot's account, so do not run both at
once. `bunx varlock run -- swamp data query 'behavior("browser-dev") &&
name == "run"' --select content` shows the last run. A whole run takes
16 to 19 minutes.

**It runs every night at 06:00 UTC** (Kevin, 2026-12-04: "proceed with
your recommendations"), under the serve daemon (`swamp-serve-stem-shovel`),
in `nightly` mode (`--input mode=nightly`; by hand the mode is `check`,
which deletes nothing and sends nothing). After the suite, whatever its
outcome:

- **`tidy`** clears the inbox notifications the run raised for the
  members of the bot's accounts, about twenty a run, which no spec
  removes (`bun run e2e:tidy --since <ms> [--apply]`,
  `scripts/browser-tests-tidy.ts`). It refuses any database but dev's.
- **`report`** tells Sentry (`bun run e2e:report --run <file>`,
  `scripts/browser-tests-report.ts`; `NIGHTLY_DRY=1` sends nothing): a
  check-in on the cron monitor `nightly-browser-tests`, so a night that
  fails and a night that never runs (the daemon or the dev server down)
  both become an issue, and one event a failed test, fingerprinted by
  the test's title, in the environment `browser-tests`. A flaky test is
  not reported; more than fifteen failures are one event; a server that
  was down is one event (`src/lib/utils/browserTestsReport.ts`, with its
  tests).

`swamp workflow schedule list` shows the schedule, and `swamp workflow
schedule pause browser-tests` stops it for a while.

What a nightly run means on this VM, accepted:

- **It runs against the dev unit,** which serves the working tree: a
  night may test uncommitted work or a server restarting. The result
  records the commit and whether the tree was dirty.
- **The session specs delete every session on the bot account's
  Sessions page on dev,** at their start and their end: keep nothing
  there you want.
- **A run by hand at 06:00 UTC collides with it** (the two share the
  bot's account).

Nobody ran these tests for weeks at a time before this: on 2026-12-04
nine of the 66 had been failing on stale selectors, eight of them for a
month (a second file input on the Dawn page) and one for six weeks (a
renamed field), and one skipped on every run because it looked for
sections named in Roman numerals.

## Coverage

`bun run test:coverage` runs both projects with V8 coverage
(`@vitest/coverage-v8`, pinned to the Vitest that Vite+ bundles) over
`src/**/*.{ts,svelte}`, leaving out the tests, the helpers and the
generated types: a text summary in the terminal, `coverage/index.html` to
browse file by file, and `coverage/coverage-summary.json` for a script.
The folder is gitignored. Instrumentation slows the FFT-heavy analysis
tests, which carry a longer timeout for it. Lines in a `.svelte` file are
counted for the component tests only, so the engines and pages behind the
Web Audio and the browser show low figures: those are the Playwright
scripts' territory (docs/agent-screenshots.md).

## Smoke test of every URL

`bun run smoke:urls` (`scripts/smoke-urls.mjs`, through varlock for the
database) requests every route twice, signed out and as the Screenshot Bot
(`x-preview-token`), and checks the status each pass expects: public pages
200, member pages a 303 to sign-in when signed out, admin pages 404 when
signed out, POST-only API routes 405, token routes their "not valid" page
for a made-up token, plus robots, sitemap, the icon and a 404 for an
unknown path; any HTML body containing a security checkpoint or an error
page fails too. Dynamic segments come from the database (the bot's first
account, its first public project and song with a mix, the first user doc).
Every `+page.svelte` and `+server.ts` under `src/routes` must have a row in
the script, or it exits 2 naming the missing ones, so new routes join the
test when they are written. `SMOKE_BASE=https://www.stemshovel.com` runs it
against production, where the signed-in pass is skipped unless the token is
recognized there (it is kept out of 1Password on purpose); the dev VM's
address bypasses the firewall's bot challenge (docs/security.md).
`--json <file>` also writes every check (the Swamp behavior reads it);
`bunx varlock run -- swamp workflow run site-audit --input stage=<stage>`
runs this and the indexability audit together and keeps both results
(docs/security.md "Through Swamp").

## The $effect audit

Svelte's `$effect` is an escape hatch, and the reflex to write one
whenever state changes (React's `useEffect`, and the training data it
left behind) costs an extra update pass per write, loses `$derived`'s
laziness, and invites ordering races and loops (Kevin's
[The $effect trap](https://www.lightningjar.com/blog/the-effect-trap-why-svelte-s-escape-hatch-gets-overused)).
So every `$effect`, `$effect.pre` and `$effect.root` in a component must
be a real side effect and say which, in a comment alone on the line
directly before it:

    // why $effect: redraws the canvas when the peaks or the size change
    $effect(() => { … });

The ladder, top first: `$derived` (writable since Svelte 5.25, so a value
a save moves on until the prop changes again is `let v = $derived(prop)`)
for anything computable from other state; a function binding for linked
inputs; `{@attach}` for element-scoped DOM work (and an effect inside an
attachment for a canvas redraw); `<svelte:window>` and `<svelte:document>`
for global listeners; prop-seeded state plus `{#key}` for drafts a server
value resets; `onMount` for one imperative thing at mount. What remains
is a side effect: a canvas, an engine or a library outside the component,
a timer, the popover API, a localStorage write, a teardown.

Three things check it. The test beside `src/lib/utils/effectCallSites.ts`
is the gate: `bun run test` fails on a call without a rationale. `bun run
audit:effects` lists every site with its reason, so the whole set can be
read again (the 2026-10-25 review: 31 sites, 26 real side effects, 5
converted); `--json <file>` writes it, and the Swamp behavior `repo` runs
it as `swamp workflow run code-audit` (docs/security.md "Through Swamp"
for the setup). The Fallow rule `svelte-effect-last-resort`
(fallow-rules.json) is a reminder at `warn`, with the ladder in its
message: Fallow 3.34 reports a Svelte file's `$effect` calls on the wrong
line and one per file, so its `fallow-ignore-next-line` suppressions never
match them (FINDINGS.md), which is why the rationale is our own comment
and the gate is the test.

Vitest, bundled with Vite+ (`vp test`), in two projects configured in
`vite.config.ts` — replicator's split, with Vitest for both halves:

| Project      | Files                                    | Environment                       |
| ------------ | ---------------------------------------- | --------------------------------- |
| `unit`       | `src/**/*.test.ts`, `tests/**/*.test.ts` | Node                              |
| `components` | `src/**/*.svelte.test.ts`                | jsdom + `@testing-library/svelte` |

```sh
bun run test               # everything, once
bun run test:unit          # one project
bun run test:components
bun run test:watch
bunx vp test run src/lib/audio/measures.test.ts   # one file
```

- **IndexedDB** (the two upload queues) runs under the `components`
  project on `fake-indexeddb`: `import "fake-indexeddb/auto"` at the top
  and a fresh `IDBFactory` per test; the queue's rows are read back
  straight from the fake store to prove what was persisted and when.
- **Co-locate** a test with what it tests: `formatTime.test.ts` beside
  `formatTime.ts`, `Transport.svelte.test.ts` beside `Transport.svelte`.
  `tests/` holds shared helpers only (`tests/helpers/fakeEngine.ts`,
  `fakeAudioBuffer.ts`) and the component setup file.
- Import the runner from `vite-plus/test`, not `vitest` (a Vite+ lint rule).
- **Unit tests** cover the pure modules: utils, the bar math
  (`lib/audio/measures`), dual-mono and peaks, the valibot schemas, and the
  server modules' pure parts. Server modules pull in the database, Blob and
  ffmpeg, so their tests `vi.mock` those (`src/lib/server/mix.test.ts`,
  `previewAuth.test.ts`); inputs a mock factory needs go through
  `vi.hoisted`, since factories are hoisted above imports. The tests run
  without the varlock plugin on every machine (`vite.config.ts` leaves it
  out under Vitest's own `VITEST`, and under CI's `SKIP_VARLOCK=1`), so
  `bun run test` here is what CI runs: the env is whatever a test's mock
  of `varlock/env` says, and `#lib/server/db/index.js` throws the moment
  it loads, so a test of a pure function must not import it through a
  server module (`data.ts` reaches the database): put the function in
  `src/lib/utils/` and test it there, or mock the module. The plugin
  stays out because it writes each non-sensitive `ENV.X` into the code
  as the stage's own value, which no mock can change (FINDINGS.md, "The
  varlock Vite plugin inlines…").
- **Component tests** render with `@testing-library/svelte`, query by role
  and name, and drive clicks with `@testing-library/user-event`. The engine
  is `fakeEngine()` — the reactive fields components read plus spies for
  what they call — so nothing needs an AudioContext. Assert on a local
  `vi.fn()` passed into the fake, not on `engine.seek`, to keep the
  `unbound-method` lint rule quiet. jest-dom matchers come from
  `tests/setup-components.ts`. Components that draw to a canvas
  (`Waveform`) are not unit-tested; jsdom has no canvas.
- **What tests do not cover**: playback itself, uploads and Blob, and the
  remote functions end to end. Those are exercised in a real browser with
  Playwright scripts driven as the Screenshot Bot (docs/agent-screenshots.md)
  and by Kevin.
- `bun run test` is the first gate in the `/release` and `/test` skills.

`tests/helpers/fakeRemoteForm.ts` stands in for a remote `form` in component
tests (spread attributes, `enhance()`, `fields.<name>.as()`, `for()`), and
`tests/setup-components.ts` stubs `ResizeObserver` for components that bind
their size. Component tests cover Notifications, ProjectPlayer,
SectionTimeline, Transport, PrivacyToggle, GlobalNav and CommentTimeline.

## Machines and the components that draw them

A machine (docs/machines.md) is tested in four layers, each beside its
file:

- **Its rules** as Story tests (`Story` from `effect/ui/testing`; from
  `foldkit/story` until the machines left Foldkit on 2026-12-09) in the
  `unit` project: `update` is pure, so each rule is a few Messages and
  an assertion on the Model, the Commands left pending or the
  Subscriptions listed, with no browser, audio or runtime
  (`src/lib/machines/tuner/machine.story.test.ts`). `Story.explore`
  holds a rule across every order of Messages. A test also holds
  `toSnapshot` of the logic's first Model to the server's drawing in
  `snapshot.ts`.
- **Its runtime** in jsdom (`// @vitest-environment jsdom` on a `.test.ts`):
  the real Effect UI runtime against `tests/helpers/fakeAudioInput.ts`,
  for what only the runtime does (a resource opened and closed, a clock,
  a crash), and the bridge's Effect UI half on a small machine of its
  own (`src/lib/machines/defineMachine.test.ts`). Wait with
  `expect.poll`: snapshots arrive on microtasks and coalesce.
- **The bridge** with a stub machine (`tests/helpers/MachineHost.svelte`),
  fake timers and a stubbed `requestIdleCallback`; call `cleanup()`
  before restoring stubbed globals in `afterEach`.
- **The component** with `vi.mock` of the machine module: the stub
  records what is sent and lets the test push snapshots, so the test
  checks what is drawn and that nothing is decided in the component.

`src/lib/utils/staticMachineImports.test.ts` is the gate on the rules: no
static import of a machine outside `src/lib/machines/`, and no `$state`
in a component that calls `createMachine`. Before a machine lands, it is
also run in headless Chrome on every page it is on (docs/machines.md,
"Testing a machine").

## DAW checks (scripts/interop, docs/daw-interop-plan.md)

Real DAWs on this VM read what Dawn exports, outside Vitest and CI:
`bun run interop:bundle` writes a fixture session bundle and DAWproject
to `.interop/` (gitignored) from the static test stems, and
`bun run interop:reaper` runs Reaper under a virtual display with
`scripts/interop/reaper.lua` and judges what it holds against the
arrangement (clip positions from the Broadcast WAV time references, the
tempo map, meters, markers and the MIDI part). It needs Reaper at
`~/opt/reaper/reaper` (`REAPER_BIN`), `Xvfb` and `xdotool`.
`bun run interop:audacity` does the same with Ubuntu's Audacity
(`apt install audacity`, which carries mod-script-pipe): its own settings
folder under `.interop/` through `XDG_CONFIG_HOME`, the stems through
`Import2` and the label track through the Import Labels menu command
with the path typed into its file dialog, then the tracks and labels
read back over the pipe. `bun run interop:sandyne` needs no display:
it exports the fixture as a Sandyne project and has Sandyne
(`~/Applications/Sandyne/sandyne`, `SANDYNE_BIN`) inspect it and render
a WAV per track, then checks each track's render is silent until its
first clip. Run them before a release that touches the export formats,
like `check:swing`.
