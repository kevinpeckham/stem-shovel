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
(`fakeAudioInput.ts`, `MachineHost.svelte`).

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
});
machine.snapshot      // reactive
machine.status        // "idle" | "loading" | "running" | "crashed" | "stopped"
machine.send(event, { load?: boolean })
```

- Until the machine runs, events wait in order and are replayed when it
  starts. `{ load: false }` waits without starting a load: a host's
  `stop()` on a machine that never loaded fetches nothing.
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
   tick every 50 ms only while `Listening`).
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
