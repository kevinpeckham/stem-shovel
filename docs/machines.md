# Machines: Foldkit programs behind Svelte components

A machine is a tool's state and every decision about it, held in a
Foldkit program with no view, while the tool's Svelte component goes on
drawing it. It is for a tool whose hard bugs are about state and time in
the browser (states that can contradict, a clock, something live to hold
open). The case for it, the alternatives and the gate are in
`docs/foldkit-machines-design-2026-12-02.md`. The tuner is the first and,
until that gate is passed, the only one.

Read a Foldkit guide before changing a machine (`FOLDKIT.md` in
`kevinpeckham/ok-tuner-foldkit`, and Foldkit's own source under
`node_modules/foldkit/dist`). This file covers what is particular to
this app.

## The layout

```
src/lib/machines/
  defineMachine.ts           the bridge's Foldkit half: a machine's parts in, a start function out
  createMachine.svelte.ts    the bridge's Svelte half: loads, starts, queues, resets, reports
  tuner/
    machine.ts               Model, Messages, init, update, the snapshot, the host events, startTuner
    input.ts                 the live part: the microphone or the host's tap, opened and closed as a managed resource
    snapshot.ts              offSnapshot: the server's first drawing (pure, type imports only)
src/lib/components/TunerMachine.svelte   draws the snapshot, sends what the person did
```

Tests sit beside each file (`machine.story.test.ts`, `machine.test.ts`,
`input.test.ts`, `defineMachine.test.ts`, `createMachine.svelte.test.ts`,
`TunerMachine.svelte.test.ts`). Shared fakes are in `tests/helpers/`
(`fakeAudioInput.ts`, `MachineHost.svelte`). `input.bass.test.ts` reads
a real bass through the same input: the chord player's sampled notes
(`tests/helpers/sampledNote.ts` decodes the app's own mp3 files with the
ffmpeg binary the app installs), each open string of both bass tunings
from its pluck through three seconds, a five-string's low B being the
B1 sample at half speed, as the chord player sounds it.

## The bridge

Two things cross between the component and the machine, each with a
Schema: a **snapshot** out (plain data, everything the component draws,
sent only when it changes), and a **host event** in (one tagged union of
what the person or the page did). A live object, such as the Practice
Amp's input node, cannot be in a Model or cross a Port, so it goes in at
start, through `live`, and the machine reaches it by closure.

`defineMachine.ts`:

```ts
defineMachine<Model, Message extends { _tag: string }, Flags, Snapshot, HostEvent,
  Live = undefined, Resources = never, ResourceServices = never>({
  Model, Message, Flags, Snapshot, HostEvent,   // Schemas
  init, update,                                  // as any Foldkit program
  toSnapshot: (model) => Snapshot,
  fromHostEvent: (event) => Message,
  subscriptions?,
  withLive?: (live) => { managedResources?, resources?, onCrash?: () => void },
}): StartMachine<Snapshot, HostEvent, Flags, Live>

type StartMachine = (options: { container: HTMLElement; flags: Flags; live: Live | undefined;
  reportCrash: (crash: MachineCrash) => void }) => RunningMachine
interface RunningMachine { send(event): void; subscribe(listener): () => void; dispose(): void }
interface MachineCrash { error: Error; model: string; message: string }   // Model and Message as JSON
```

`start` throws when the container has no id, because Foldkit would
otherwise run nothing and say nothing (FINDINGS.md).

`createMachine.svelte.ts`, called once while a component is set up:

```ts
const machine = createMachine({
  load: () => import("#lib/machines/<tool>/machine.js").then((m) => m.start<Tool>),
  initial,            // the server's drawing, and what shows until the machine runs
  flags: () => Flags, // read once, at start
  live?,              // the live objects, by getter
  id,                 // $props.id(): unique on the page; empty throws
  feature,            // the Sentry tag on a crash report
  loadOn?,            // "idle" (default) | "first-event"
  onchange?,          // (next, previous) after each new snapshot
  whileWaiting?,      // (initial, waiting events) => what to draw until the machine speaks
});
machine.snapshot      // reactive
machine.status        // "idle" | "loading" | "running" | "crashed" | "stopped"
machine.send(event, { load?: boolean })
machine.preload()     // fetch and start it now, with no event
```

- Until the machine runs, events wait in order and are replayed when it
  starts. `{ load: false }` waits without starting a load: a host's
  `stop()` on a machine that never loaded fetches nothing.
- **While events wait, the page draws `whileWaiting(initial, events)`**
  where a machine gives one: the tuner draws "starting" from the moment
  of the press (`waitingSnapshot` in `tuner/snapshot.ts`), since its
  script can take seconds on a slow connection and the machine cannot
  say anything before it arrives. The stand-in stays up from the
  machine's start until its first snapshot, or the page would flash
  back to `initial` in between. It is not a snapshot: `onchange` does
  not hear it. It lives outside the machine's module (which is not
  loaded yet), so it repeats a little of `update`, and a Story test
  holds the two together over a list of event sequences: keep it to what
  must be seen at once.
- `preload()` asks for the machine without sending it anything: a page
  calls it when the tool scrolls into view.
- On unmount the machine is disposed of, the status is `stopped` and the
  snapshot goes back to `initial` (so `onchange` hears the tool stop).
- On a crash, or a script that fails to load or start, the snapshot goes
  back to `initial`, the status is `crashed`, later events are dropped,
  and `@sentry/sveltekit` is imported to report the error with the tag
  `feature` and the Model and Message as extras.

## The load policy

The machine's module (with Effect and Foldkit) is only ever loaded by a
dynamic `import()` in the browser, so the server never runs it and draws
`initial`.

- **`"idle"`, the default:** loaded when the browser is idle after the
  page has drawn (`requestIdleCallback` with a 2 s deadline; a 200 ms
  timer where it is missing, Safari before 26), or at once on the first
  event. For a page the tool is the reason to open (`/tuner`). A tool
  that mounts only when its panel opens (the Practice Amp's and the
  looper's tuner) loads when the panel opens.
- **`"first-event"`:** loaded on the first event only. For a page where
  the tool is one thing among many (the home page's tuner), so a visitor
  who never touches it downloads nothing. A listener that could start
  the tool (the tuner's hover start) is wired only where it can, or a
  pointer would fetch the machine.
  **What it costs:** the first press waits for the script, and on a
  slow connection it waits behind whatever the page is still
  downloading (seconds on the home page, measured on production: "On
  production, before and after"). So since v0.287.1 the home page
  calls the tuner's `prefetch()` as the demo scrolls into view (the
  page's `visibleShare`, as it warms the drum kit and the piano), and
  the press itself is drawn at once (`whileWaiting`).

## Writing a second machine

The tuner is the worked example; follow its files.

1. **Read the component** you are replacing and list its state, its
   props, its exported methods and every rule hidden in its handlers. Run
   it in a scratch test for anything you are not sure of: a rule that
   turns out to be a defect is fixed on purpose and said so (the tuner
   has two, below).
2. **`machine.ts`:** the Model as Schemas, with a tagged union for the
   tool's state (`TunerState`: Off, Starting, Listening, Failed) so that
   contradictory states cannot be written. Import the app's pure modules
   (`audio/pitch.ts`, `constants/tunings.ts`, `utils/tunerPreferences.ts`),
   never copies. Side effects are Commands (`SavePreferences`).
3. **The edge:** a `Snapshot` Schema with what the template reads, under
   the component's own names, and `toSnapshot`; a `HostEvent` union with
   what the person does (`PressedPower`, `ChoseTuning`, `TypedA4` …) and
   what the page asks (`RequestedStart`, `RequestedStop`), and
   `fromHostEvent` wrapping it in one Message.
4. **Anything live** (`input.ts`): a managed resource whose requirements
   follow the Model (`inputRequirements`), so the runtime opens it while
   the state needs it and releases it when not. Its `acquire` cannot
   require a service: build it in `withLive` around the host's `live`
   object, and return an `onCrash` that closes whatever is open, since a
   crash releases nothing.
5. **A clock** is a Subscription gated on the state (the tuner's readings
   tick every 50 ms only while `Listening`). A single wait caused by one
   Message is a Command instead (the tuner's 1.2 s before it says what a
   start waits for). Memory over time is the Model's too: what the
   tuner's live region speaks is decided in `update`, counted in
   readings (`Listening.announcer`), not in the component.
6. **`snapshot.ts`:** the first drawing as a pure function with type
   imports only, held to `init` by a test. The component imports it
   statically; nothing else from the machine.
7. **Export `start<Tool> = defineMachine({ … })`.**
8. **The component:** the original's template, reading
   `machine.snapshot`; handlers become `send(...)`; exported methods send
   too. No `$state` about the tool, no `$effect`. Display values worked
   out from the snapshot are fine as `$derived`. Swap it in by changing
   the import at each call site, and keep the old component one release.

## The rules

- A machine-backed component decides nothing and keeps no `$state` about
  the tool (`staticMachineImports.test.ts` checks the `$state`).
- Nothing under `src/lib/machines/` is imported statically outside it,
  except `createMachine.svelte` and a machine's `snapshot`; types are
  fine, `import { type X }` is not (with `verbatimModuleSyntax` it keeps
  the module). The same test walks `src/` for it.
- Foldkit's recommended lint rules run over `src/lib/machines/**/*.ts`
  (not tests, not `.svelte.ts`) in `bun run lint`.
- `foldkit` is pinned exactly and upgraded together with Effect, which
  Foldkit pins to a minor (`~4.1.0`).

## In development

`bun run dev` serves the machines without Foldkit's Vite plugin, and a
small stand-in in `vite.config.ts` answers the runtime's request for a
preserved Model at once (without it every start waits 500 ms and warns).

`FOLDKIT_DEV=1 bun run dev` adds Foldkit's plugin, limited to the
machines' Foldkit files (not the bridge's Svelte half, a `snapshot.ts` or
a test), so a machine's Model survives an edit of its own files and
Svelte's hot reload is untouched elsewhere. Never in a build or under
Vitest. Foldkit's devtools overlay is left out: SvelteKit cannot inject
it.

The edit reloads the whole page; the machine then starts in the state it
was in (seen on the tuner on 2026-12-03: on before the edit, on again
after it). The plugin hands that state to the next page that starts the
machine, whichever browser opens it, so read what a tool shows before
pressing anything (FINDINGS.md, 2026-12-03).

Foldkit warns in the console when an `update` takes over 4 ms
("Slow update"), in development only. On the dev server the tuner's
updates sometimes take 5 to 7 ms; nothing of it reaches a build.

## Testing a machine

- **Story tests** (`machine.story.test.ts`, Node): one per rule of
  `update`, with `foldkit/story` (`story`, `given`, `message`, `model`,
  `Command.expectExact`, `Command.resolve`). No browser, no audio, no
  runtime. A deliberate difference from the old component is a test
  whose name starts with "DIFFERENCE:".
- **A Command that waits** (the tuner's `WaitBeforeSlowStartHint`)
  stays pending in a story, and a story sends no Message while one is.
  Number what the wait belongs to and have `update` ignore any other
  number; a story then resolves it with a number nothing has
  (`timerSetAside`) and sends the real report by hand where it wants it.
  Compare returned Commands by `name` and `args`, not with `toEqual`
  (each carries its own Effect; FINDINGS.md).
- **The first drawing:** `toSnapshot(init(flags).model)` equals
  `offSnapshot(preferences)`.
- **The runtime** (`machine.test.ts`, jsdom): the real Foldkit runtime
  against `tests/helpers/fakeAudioInput.ts` (a fake `getUserMedia`,
  `AudioContext` and analysers playing a sine, with counters and
  `holdPrompt()` to keep the permission prompt open): the input opened
  and closed, the readings on their clock, a crash closing what was open.
- **The bridge** (`createMachine.svelte.test.ts`): a stub machine through
  `tests/helpers/MachineHost.svelte`, fake timers and a stubbed
  `requestIdleCallback`. Call testing-library's `cleanup()` before
  restoring stubbed globals in `afterEach`, or the unmount runs without them.
- **The component** (`TunerMachine.svelte.test.ts`): `vi.mock` the
  machine module with a stub that records what is sent and lets the test
  push snapshots; it checks what is drawn and that the component decides
  nothing.
- **The browser pass:** before a machine lands, every page it is on, in
  headless Chrome with a fake microphone file: the tool works, leaving
  by a link and by Back ends every microphone track, a `first-event` page
  requests nothing of the machine before the first event, and the DOM,
  classes, ARIA and computed styles match the old component.

## What Foldkit does that surprises

- A container with no id: Foldkit runs nothing and reports nothing, in
  production too. Both halves of the bridge throw instead.
- Snapshots coalesce: a burst of events in one task comes out as the
  latest snapshot, not one per step. `onchange` hears what was seen.
- Events sent before the program boots are buffered by Foldkit; the
  bridge's own queue covers the time before the script has loaded.
- A managed resource's `acquire` is uninterruptible, so a stop during the
  permission prompt cannot cancel it; the runtime releases the microphone
  once it opens. A crash releases nothing: hence `onCrash`.
- `dispose` and a crash send nothing on a Port. The bridge resets the
  snapshot itself.
- The renderer stays in a machine's bundle although nothing is drawn
  (about half of Foldkit's share in 0.170.0).
- In development the runtime asks Foldkit's Vite plugin for a preserved
  Model and waits 500 ms for an answer; see "In development".
- `Runtime.hydrate` cannot adopt Svelte's server HTML, which is one reason
  Foldkit draws nothing here.

## The cost, measured

On production builds served locally, headless Chrome, empty cache,
2026-12-02 (the tuner, against `dev` at 1ee0f294):

First-visit client JavaScript, gzip (raw and Brotli in the log), with no
interaction after 5 s idle, and after the first press of On / Off (on
`/practice-amp` and `/looper`, opening the Tuner panel):

| Page            | `dev`, load | Branch, load | Branch, after the press     |
| --------------- | ----------- | ------------ | --------------------------- |
| `/tuner`        | 230.1 kB    | 333.3 kB     | 333.3 kB (loaded when idle) |
| `/`             | 609.6 kB    | 610.0 kB     | 712.8 kB                    |
| `/practice-amp` | 436.8 kB    | 437.2 kB     | 540.0 kB                    |
| `/looper`       | 477.5 kB    | 477.8 kB     | 580.6 kB                    |

The machine is two chunks, 102.8 kB gzip (309.6 kB raw, 90.3 kB
Brotli): one with Foldkit, the tuner and the Effect modules only they
use (79.1 kB gzip), and Effect's core (25.7 kB gzip), which the build
now shares with the song page. The song page's own first visit grew
from 106.1 to 114.2 kB gzip for it (the shared chunk holds what both
use). Before the first event the pages carry 0.3 to 0.4 kB gzip more
(the bridge and `snapshot.ts`); the home page requests nothing of the
machine until the first press.

When a press takes effect (the tuner listening, fake microphone), median
of five:

| Measure                                                  | `dev`   | Branch                      |
| -------------------------------------------------------- | ------- | --------------------------- |
| `/tuner`, pressed from the first moment, from navigation | 331 ms  | 351 ms                      |
| `/tuner`, pressed after the page is idle, from the click | 52 ms   | 47 ms                       |
| `/`, pressed from the first moment, from navigation      | 1126 ms | 1255 ms                     |
| `/`, pressed after the page is idle, from the click      | 28 ms   | 89 ms (fetches the machine) |

Layout shift on load is unchanged on all four pages (0.0002, 0.0089,
0.0014 and 0.0009). On the server, `/tuner`'s page chunk is 1.7 kB as
before; the output gains `chunks/machine.js` (181 kB, never loaded at
runtime) and its shared `chunks/Effect.js` grows from 314.7 to 383.6 kB.

## On production, before and after (2026-12-03)

Measured against `www.stemshovel.com` an hour apart, v0.286.0 (the
original tuner) and then v0.287.0 (the machine), by `bun run
perf:routes` (`scripts/perf-routes.mjs`): headless Chrome on the dev VM,
an empty cache for every run, the median of five runs ("desktop": the VM
as it is) or of three ("phone": Lighthouse's mobile throttling, 1.6 Mbps
and a CPU four times slower). A lab measure from a data center, not a
visitor's: read the differences, not the absolute times. Script sizes
are bytes on the wire for everything of type script, the app's own
chunks and third parties', so they are not the gzip figures above.

**A cold visit, left to settle.** The first paint of content, then the
scripts fetched:

| Page            | Paint, desktop | Paint, phone   | Scripts          |
| --------------- | -------------- | -------------- | ---------------- |
| `/tuner`        | 248 → 244 ms   | 1928 → 1944 ms | 270.2 → 381.0 kB |
| `/`             | 536 → 568 ms   | 5036 → 4880 ms | 701.1 → 700.3 kB |
| `/practice-amp` | 264 → 264 ms   | 3372 → 3448 ms | 506.2 → 506.1 kB |
| `/looper`       | 296 → 280 ms   | 3788 → 3736 ms | 553.3 → 553.2 kB |
| a song page     | 464 → 528 ms   | 4472 → 4532 ms | 640.6 → 649.7 kB |
| `/metronome`    | 212 → 236 ms   | 2004 → 2020 ms | 281.3 → 281.2 kB |

`/metronome` has no tuner and is the control: it moved by 24 ms, so a
difference of that order is the measure's own spread. Nothing in a
page's load moved beyond it: paint, the load event, the moment the
tuner's button works (`/tuner` 349 → 348 ms, `/` 1164 → 1237 ms) and
layout shift (unchanged to three places everywhere). `/tuner` carries
110.8 kB more script, fetched when the browser is idle; the home page
carries none until the first press; a song page 9.1 kB more (Effect's
shared core). `/idea-recorder` asks a signed-out visitor to sign in on
production, so it was not measured there.

**A press of On, from the click to the tuner listening** (fake
microphone):

| Press                         | Desktop     | Phone         |
| ----------------------------- | ----------- | ------------- |
| `/tuner`, at the first moment | 15 → 24 ms  | 40 → 950 ms   |
| `/tuner`, on a settled page   | 16 → 26 ms  | 39 → 71 ms    |
| `/`, at the first moment      | 34 → 198 ms | 127 → 8887 ms |
| `/`, on a settled page        | 21 → 100 ms | 86 → 4080 ms  |

- **`/tuner` holds.** Once the machine is in, a press costs about 10 ms
  more. Pressed before the idle load on the throttled profile, it waits
  for the machine's 112 kB: about 0.9 s, once.
- **The home page does not, on a slow connection.** Its first press
  fetches the machine (two scripts, 110 kB), and on the throttled
  profile that fetch queues behind what the page is already
  downloading: the demo song's stems, about 14 MB, begun in the first
  two seconds of a visit (this run counted 29 MB, each file twice: a
  fault of the measure, corrected under "The audio was not fetched
  twice" below). The press then
  takes four to nine seconds, and the button shows nothing meanwhile:
  the original drew "starting" at once, and a machine that has not
  loaded cannot. On the desktop profile the same press is 80 to 165
  ms slower than the original's, which is at or just past the gate's 150
  ms. Kevin said yes to the three remedies the same day, and v0.287.1
  has them: the tuner draws "starting" at the press, the home page
  fetches the machine as the tuner scrolls into view, and the Dawn demo
  no longer loads its audio at the page's load (below).

**Five seconds of listening on `/tuner`:** script time 106 → 167 ms
(desktop) and 442 → 621 ms (phone, of 5000); the heap 8.3 → 12.8 MB.
More than the spike's 14%, and still a small share of a core.

**From the field, for the gate.** Kept as they stood on 2026-12-03:

- **Sentry:** six unresolved issues in production, none on a page with
  the tuner and none about a microphone or an audio context. An hour
  after the release: nothing new.
- **Server answers** (Vercel's function time to first byte, production,
  the 14 days to 2026-12-03, p50 / p75). Read again with
  `vercel metrics vercel.function_invocation.ttfb_ms --aggregation p75
  --group-by route --group-by functionStartType -e production --since
  14d --granularity 1d --limit 200 --json`:

| Route           | Warm         | Cold               |
| --------------- | ------------ | ------------------ |
| every route     | 55 / 165 ms  | 4163 / 4566 ms     |
| `/`             | 234 / 315 ms | 4959 / 5108 ms     |
| a song page     | 289 / 492 ms | 4915 / 5033 ms     |
| `/tuner`        | 37 / 49 ms   | none in the window |
| `/practice-amp` | 71 / 98 ms   | none in the window |
| `/looper`       | 111 / 143 ms | none in the window |
| `/metronome`    | 37 / 54 ms   | none in the window |

The server's Effect chunk grew with this release, so the cold figures
are the ones to compare (511 cold starts in the window, 86 of them on
`/`).

- **Visitors' own load times** (Speed Insights, per route) are on
  Vercel's dashboard only: its API asks for a paid plan.

The runs' own numbers are in `.screenshots/perf/` on the dev VM
(`before-v0.286.0.json`, `after-v0.287.0.json`; not committed). At the
gate: `bun run perf:routes gate`, then `bun run perf:routes --compare
after-v0.287.0 gate`.

### After the remedies (v0.287.1)

Seen in headless Chrome on the dev server on 2026-12-03, then measured
on the dev branch's preview deployment (a production build, the
staging data) with `PERF_BASE=… PERF_ROUTES=/tuner,/ bun run
perf:routes`; production is measured again after the release.

| Press, v0.287.1 on the preview          | Desktop      | Phone        |
| --------------------------------------- | ------------ | ------------ |
| the button answers ("Starting…" or on)  | 1 to 4 ms    | 3 to 16 ms   |
| `/`, in view for three seconds, then on | 20 ms        | 97 ms        |
| `/`, pressed the moment it scrolls in   | 90 to 116 ms | 2.4 to 5.5 s |
| `/tuner`, on a settled page             | 18 ms        | 64 ms        |
| `/tuner`, at the first moment           | 50 ms        | 0.9 s        |

On production itself after the release (v0.288.0, 2026-12-04, five
runs and three; `after-v0.288.0.json`) the same holds: the button
answers in 2 to 16 ms; the home page's press in view is on in 23 ms
(desktop) and 108 ms (phone); pressed the moment it scrolls in, 116 to
131 ms and 2.4 to 6.7 s; `/tuner` settled, 19 and 67 ms. Page loads are
where they were.

A press the instant the tuner scrolls into view still
waits for the script on a throttled connection, but it is answered at
once, and three seconds later the script is in.

- **The press is drawn at once.** With the machine's script held back
  three seconds, the button reads "Starting…" and is disabled within
  about 10 ms of the press on `/` and on `/tuner`, and goes straight to
  on when the script arrives, with no flash of off between.
- **The home page has the machine before the press.** Nothing of it is
  requested at load; it is requested when the tuner scrolls into view;
  the press then fetches no script.
- **The Dawn demo's audio waits for the demo.** Two demos asked for the
  featured song's five stems at the same moment: the song player at the
  top of the page and the Dawn demo two screens down, which plays the
  same files. The Dawn demo now loads its arrangement on mount, draws
  its timeline from the stored peaks, and asks for its audio when it
  first comes into view or Play is pressed (`studio.load(song, { cold:
  true })`, then `ensureReferenced`). What that saves is the decoding
  of five stems, and the memory they are held in, for a visitor who
  never scrolls that far; it does not save bytes in Chrome (next).
- **What is left:** the song player's own 14 MB. The player is on
  screen when the page opens on every size of screen measured, so "when
  it scrolls into view" is at once; not fetching it up front means
  either the first Play waits for the download or the demo plays
  streamed (docs/stem-streaming.md). That is a choice about how the
  main demo plays, and it is Kevin's (`docs/backlog.md`).

### The audio was not fetched twice (corrected 2026-12-04)

The runs above, and what was said from them on 2026-12-03, counted the
home page's audio at 29 MB, "each file fetched twice", and v0.287.1 at
half that. That was the measure's fault, not the page's. The scripts
added the firewall's header with Playwright's `page.route`, and
Playwright switches the browser's HTTP cache off while a route is set.
With the cache off, the two demos' requests for one file are two
downloads. With it on, as in a visitor's Chrome, the second request
shares the first one's download:

| Home page, first visit, cache on            | Requests | On the wire |
| ------------------------------------------- | -------- | ----------- |
| v0.287.0 on production (both demos at load) | 10       | 14.2 MB     |
| v0.288.0 on staging, at load                | 5        | 14.1 MB     |
| the same, after scrolling to the Dawn demo  | 10       | 14.1 MB     |

So a visitor's Chrome fetched about 14 MB before and fetches about 14
MB now; the Dawn demo's five requests are answered from the cache
either way. Safari and Firefox were not measured. What stands from the
runs above: every timing, the script sizes (no page asks for a script
twice), and the slow first press on a throttled connection, which
queued behind 14 MB of audio, not 29. What does not: any total that
includes the home page's or a song page's audio (`totalKB`), and the
"30.3 to 15.8 MB". `scripts/perf-routes.mjs` now adds its header
through CDP's Fetch domain for the stage's own origin, which leaves the
cache on; runs made before 2026-12-04 had it off (FINDINGS.md).
