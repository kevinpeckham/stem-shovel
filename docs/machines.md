# Machines: Effect UI logic behind Svelte components

A machine is a tool's state and every decision about it, held in an
Effect UI component with no view, while the tool's Svelte component goes
on drawing it. It is for a tool whose hard bugs are about state and time
in the browser (states that can contradict, a clock, something live to
hold open). The case for it, the alternatives and the gate are in
`docs/foldkit-machines-design-2026-12-02.md`, written when the machines
ran on Foldkit. The tuner is the first machine and the only one: the
pilot's gate was passed on 2026-12-09 (that document, "Decided,
2026-12-09"), and a second machine waits for Kevin's word.

**The machines ran on Foldkit until 2026-12-09.** Foldkit is retired.
Its successor, Effect UI, is part of the `effect` package (`effect/ui`,
from 4.2.0). The bridge's machine half (`defineMachine.ts`), the tuner's
machine and its input were rewritten on it, with their tests; the
bridge's Svelte half, the tuner's component, their tests, the tuner's
runtime test and every call site needed no change. `foldkit`, its Vite
and lint plugins and `@effect/platform-browser` left the dependencies.

**Every `effect/ui` module is marked unstable** (`@stability unstable`
in the package), so an upgrade of `effect` may break a machine. The
bridge is where such a break is absorbed: `defineMachine.ts` is the only
file that mounts a program, watches its Model and hears its failure
(`Renderer.mount`, the host interface and its `commit`, the mount's
`fallback`). A break in the component API itself (`Component`,
`Command`, `Subscription`, `UiSchema`, `Story`) reaches a machine's own
files and its Story tests. `effect` is pinned exactly, and a bump of it
runs the machines' tests before anything else:

```bash
bunx vp test run src/lib/machines \
  src/lib/components/TunerMachine.svelte.test.ts \
  src/lib/utils/staticMachineImports.test.ts
```

Read Effect UI's own guides before changing a machine. They are in the
package, written for agents: `node_modules/effect/ai-docs/src/90_ui/`
(`index.md` first, then `01_basics`, `05_state`, `10_testing` and
`12_hosts`, whose `10_sharing-logic.ts` shows `.logic(...)`, the form a
machine is written in). This file covers what is particular to this
app.

## The layout

```
src/lib/machines/
  defineMachine.ts           the bridge's Effect UI half: a machine's parts in, a start function out
  createMachine.svelte.ts    the bridge's Svelte half: loads, starts, queues, resets, reports
  tuner/
    machine.ts               Model, Messages, init, update, Commands, Subscriptions, the snapshot, the host events, startTuner
    input.ts                 the live part: the microphone or the host's tap, as a service opened in a Scope
    snapshot.ts              offSnapshot, waitingSnapshot: the first drawing and the one while events wait (pure, type imports only)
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
Amp's input node, cannot be in a Model, so it goes in at start, through
`live`: the machine builds a Layer of services around it, and its
Subscriptions and Commands ask for those services.

`defineMachine.ts`:

```ts
defineMachine<Model, Message, Flags, Snapshot, HostEvent, Live = undefined, R = never>({
  logic: (trace) => Component.Logic,   // the machine's logic, its `update` wrapped in `trace`
  Snapshot, HostEvent,                 // Schemas
  toSnapshot: (model) => Snapshot,
  fromHostEvent: (event) => Message,
  live: (live: Live | undefined) => Layer.Layer<R>,   // the services, built once per start
}): StartMachine<Snapshot, HostEvent, Flags, Live>

type StartMachine = (options: { container: HTMLElement; flags: Flags; live: Live | undefined;
  reportCrash: (crash: MachineCrash) => void }) => RunningMachine
interface RunningMachine { send(event): void; subscribe(listener): () => void; dispose(): void }
interface MachineCrash { error: Error; model: string; message: string }   // Model and Message as JSON
```

A machine is an Effect UI component with everything but a view: what
`Component.define(...)` gives, finished with `.logic(...)`. Its props
are the flags. `start` mounts that logic with `Renderer.mount`, in a
Scope of its own, on a host that draws nothing (`nothingDrawn`: Effect
UI publishes its host interface, and this one fills it with functions
that do nothing). Then:

- **Events in** are decoded against `HostEvent` by the bridge. One that
  does not decode is refused with a console warning, and the machine
  runs on. The root's own `send` checks nothing.
- **Snapshots out** follow the host's `commit`, which Effect UI calls
  once at the end of each flush and after mounting. The bridge then
  reads the root's Model, makes the snapshot and tells its listeners if
  it differs from the last one sent (by the Snapshot Schema's
  equivalence). It does this in a microtask, so the first snapshot
  arrives just after `start` returns, and a burst of events in one task
  comes out as one snapshot.
- **A crash** reaches the bridge through the mount's `fallback`, the
  one place a failed root is reported, and with the failure's cause
  only. So the bridge hands each machine a `trace` to wrap its `update`
  in, which remembers the Model and the Message being handled. A crash
  outside `update` (a Subscription that throws, as in the tuner's
  runtime test) reports the Model as last published and `"null"` for
  the Message.
- **`dispose`** closes the Scope. That ends every Subscription, and with
  it whatever the machine holds (the microphone).
- `start` throws when the mount itself fails (a `live` Layer that will
  not build, say). The Svelte half reports that as a crash with no
  Model.
- The `container` is a `div` the Svelte half makes and never puts in
  the page. Nothing is drawn in it, and Effect UI asks for no id on it.

`createMachine.svelte.ts`, called once while a component is set up:

```ts
const machine = createMachine({
  load: () => import("#lib/machines/<tool>/machine.js").then((m) => m.start<Tool>),
  initial,            // the server's drawing, and what shows until the machine runs
  flags: () => Flags, // read once, at start
  live?,              // the live objects, by getter
  id,                 // $props.id(): unique on the page, names the container; empty throws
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
- `preload()` asks for the machine without sending it anything.
- On unmount the machine is disposed of, the status is `stopped` and the
  snapshot goes back to `initial` (so `onchange` hears the tool stop).
- On a crash, or a script that fails to load or start, the snapshot goes
  back to `initial`, the status is `crashed`, later events are dropped,
  and `#lib/utils/sentryBrowser.js` is imported to report the error with
  the tag `feature` and the Model and Message as extras. A crashed
  machine is disposed of a microtask later, once the report has
  returned: the runtime is still inside the `fallback` when it is made.

## The load policy

The machine's module (with Effect and Effect UI) is only ever loaded by
a dynamic `import()` in the browser, so the server never runs it and
draws `initial`.

- **`"idle"`, the default:** loaded when the browser is idle after the
  component has mounted (`requestIdleCallback` with a 2 s deadline; a
  200 ms timer where it is missing, Safari before 26), or at once on the
  first event. Every call site uses it today. On `/tuner` the tool is
  the reason to open the page. A tuner that mounts only when its panel
  opens (the Practice Amp's, the looper's and the Idea Recorder's) loads
  when the panel opens. The home page mounts the tuner's component
  through `LazyMount` as the demo nears the screen (since v0.292.0), so
  the component and its machine are fetched then, and a visitor who
  never scrolls that far downloads neither.
- **`"first-event"`:** loaded on the first event only. For a page where
  the tool is one thing among many and is mounted with the page, so a
  visitor who never touches it downloads nothing. A listener that could
  start the tool (the tuner's hover start) is wired only where it can,
  or a pointer would fetch the machine. No page uses it today: the home
  page did, from v0.287.0 until it began mounting its demos lazily. The
  policy and its tests stay.
  **What it costs:** the first press waits for the script, and on a
  slow connection it waits behind whatever the page is still
  downloading (seconds on the home page, measured on production when
  the machine ran on Foldkit: "On production, before and after"). The
  remedies of v0.287.1 are still in the code: the press itself is drawn
  at once (`whileWaiting`), and the component's `prefetch()` (the
  bridge's `preload()`) fetches the machine ahead of a press. The home
  page called `prefetch()` as the demo scrolled into view until
  v0.292.0; nothing calls it today.

## Writing a second machine

The tuner is the worked example; follow its files. A second machine
waits for Kevin's word (above).

1. **Read the component** you are replacing and list its state, its
   props, its exported methods and every rule hidden in its handlers. Run
   it in a scratch test for anything you are not sure of: a rule that
   turns out to be a defect is fixed on purpose and said so (the tuner
   has two, below).
2. **`machine.ts`:** the Model as Schemas, with a tagged union
   (`UiSchema.TaggedEnum`) for the tool's state (`TunerState`: Off,
   Starting, Listening, Failed) so that contradictory states cannot be
   written. The component is defined with `Component.define`: a name,
   the flags as its `props`, the Model, the Messages and
   `restore: false`. `update` is one pure handler per Message
   (`Tool.update`), each returning the Model or a step
   (`$.set(model).run(command)`). Import the app's pure modules
   (`audio/pitch.ts`, `constants/tunings.ts`, `utils/tunerPreferences.ts`),
   never copies. Side effects are Commands (`Command.make`, as
   `SavePreferences`).
3. **The edge:** a `Snapshot` Schema with what the template reads, under
   the component's own names, and `toSnapshot`; a `HostEvent` union with
   what the person does (`PressedPower`, `ChoseTuning`, `TypedA4` …) and
   what the page asks (`RequestedStart`, `RequestedStop`), and
   `fromHostEvent` wrapping it in one Message.
4. **Anything live** (`input.ts`): a service (`Context.Service`) that
   `live` builds as a Layer around the host's live objects, and that
   opens the thing with `Effect.acquireRelease`. A Subscription whose
   Stream opens it is listed exactly while the Model wants it
   (`wantsInput`), so the runtime opens it while the state needs it and
   releases it when the Subscription leaves the list, when the machine
   is disposed of and when it crashes. No hook closes anything by hand.
   A Subscription's Stream cannot fail, so a failed start is an element
   of it: a Message (`FailedAcquireInput`).
5. **A clock** is a Subscription listed on the state (the tuner's
   readings tick every 50 ms only while `Listening`), keyed by what it
   depends on (`Subscription.make("readings", floorOf(model), readings)`:
   a new floor restarts the readings and leaves the input open). A
   single wait caused by one Message is a Command instead (the tuner's
   1.2 s before it says what a start waits for). Memory over time is the
   Model's too: what the tuner's live region speaks is decided in
   `update`, counted in readings (`Listening.announcer`), not in the
   component.
6. **`snapshot.ts`:** the first drawing as a pure function with type
   imports only, held to `init` by a test. The component imports it
   statically; nothing else from the machine.
7. **Export the logic twice,** once for the bridge and once, with
   `untraced`, for the Story tests. A machine with no services gives
   `Layer.empty` as its `live`.

   ```ts
   const logic = (trace: TraceUpdate) => Tool.logic({ init, update: trace(update), subscriptions });
   export const ToolLogic = logic(untraced);
   export const startTool = defineMachine({
   	logic,
   	Snapshot,
   	HostEvent,
   	toSnapshot,
   	fromHostEvent,
   	live,
   });
   ```

8. **The component:** the original's template, reading
   `machine.snapshot`; handlers become `send(...)`; exported methods send
   too. No `$state` about the tool, no `$effect`. Display values worked
   out from the snapshot are fine as `$derived`. Swap it in by changing
   the import at each call site, and keep the old component one release.

## The tuner's input (2026-12-09)

What the tuner listens to is the machine's to decide, from three things:
the input chosen by hand (`input` in the Model, saved with the tuning
and A4), what the host offers (`live.source()`: the Practice Amp's input
while the amp is on) and what the browser lists.

- **Automatic** (no input chosen) opens the host's input when it offers
  one, the browser's default microphone otherwise. **An input chosen by
  hand** is opened as exactly that device, whatever the host offers.
- **Every start is a new Subscription.** The input's key carries the
  start's number and the device (`input:3,"<id>"`), so choosing another
  input while listening is a new start: the runtime closes the first
  microphone, then opens the second. A choice while off is only saved;
  after a failed start it is the next try.
- **On automatic the readings watch the host.** Each reading first asks
  the service whether the host offers its input now. Offered while a
  microphone is open: a new start, onto the host's input. Withdrawn
  while it is the one open: the tuner goes off, not by hand. It never
  opens a microphone that nobody asked for.
- **The list of inputs is a Subscription of its own**, run only while an
  input is open (a browser names its devices only once it has allowed
  one): the list now, and again after each `devicechange`. The Model
  keeps the last list when the tuner is switched off.
- **The snapshot says what is open** (`hearing`: the host's input, or a
  microphone and its name), which the component draws between notes.

The Story tests hold each of these; the runtime tests
(`machine.test.ts`) hold the opening and closing against a fake
microphone; `tests/e2e/amp.spec.ts` holds the amp's side on the song page.

## The rules

- A machine-backed component decides nothing and keeps no `$state` about
  the tool (`staticMachineImports.test.ts` checks the `$state`).
- Nothing under `src/lib/machines/` is imported statically outside it,
  except `createMachine.svelte` and a machine's `snapshot`; types are
  fine, `import { type X }` is not (with `verbatimModuleSyntax` it keeps
  the module). The same test walks `src/` for it.
- A machine's `update` goes through the bridge's `trace`, or a crash in
  it is reported without the Model and Message it was handling.
- A machine imports `effect/ui` and nothing under it but
  `effect/ui/testing` in its tests: not `effect/ui/html` (the browser
  host) and not `effect/ui/kit` (the components), which a program with
  no view has no use for. Nothing checks this by machine.
- No lint rules of the framework's run over the machines. Foldkit's
  did, in `bun run lint`; Effect UI ships none, so its conventions are
  held by review. `bun run lint` still lints and type-checks the
  machines as it does any `.ts` file.
- `effect` is pinned exactly, and Effect UI moves with it. A bump runs
  the machines' tests (the command is at the top of this file).

## In development

`bun run dev` serves the machines as it serves any module: nothing in
`vite.config.ts` is about them. Foldkit's Vite plugin
(`FOLDKIT_DEV=1`), the stand-in that answered its runtime's request for
a preserved Model, and its "Slow update" console warnings went with
Foldkit.

So a machine's Model does not survive an edit of its files. What the
dev server does to a running machine on such an edit has not been
looked at since the port: reload the page after one. Effect UI's
devtools are a separate package (`@effect/ui-devtools`), not installed
here; by the account of the port's first attempt (the playbook, under
"What Effect UI does that surprises") they attach to Effect UI's own
browser host and not to a host like the bridge's.

## Testing a machine

- **Story tests** (`machine.story.test.ts`, Node): one per rule of
  `update`, with `Story` from `effect/ui/testing`, over the logic the
  machine exports for them (`TunerLogic`). Nothing runs in a Story: no
  browser, no audio, no runtime. `Story.start(logic, flags)` gives a
  cursor for a one-line question (`.given(model)`, `.send(message)`,
  then `.model`, `.pending`, `.subscriptions`). `Story.make` is scoped,
  and when its Scope closes it fails on a Command still pending (the
  file's `story(...)` helper wraps it). A deliberate difference from the
  old component is a test whose name starts with "DIFFERENCE:".
- **A Command is data in a Story** until the test settles it:
  `expectExact(SavePreferences.make({ … }))` names the one issued,
  `expectNone()` says there is none, `resolve(Command, message)` gives
  its result. Or read `pending` and compare by `command.name` and
  `command.args`.
- **A Command that waits** (the tuner's `WaitBeforeSlowStartHint`)
  stays pending, and a Story sends no Message while one is. Number what
  the wait belongs to and have `update` ignore any other number; a story
  then resolves it with a number nothing has (`timerSetAside`) and sends
  the real report by hand where it wants it.
- **A Subscription is asserted by its key** (`"input"`,
  `"readings:40"`: the name and what it depends on), and the test
  delivers its Messages by hand (`s.subscription("input", message)`).
  Delivering to one that is not listed throws.
- **Every order of what can happen:** `Story.explore` searches every
  order of the Messages and Command results it is given, to a depth,
  against an `invariant` or a `transition`. The tuner has two such
  rules, each from three sets of flags to a depth of eight: the input
  is wanted exactly while starting or listening, and only a press,
  `start()` or a permitted hover ever asks for it.
- **The first drawing:** `toSnapshot(Story.start(TunerLogic, flags).model)`
  equals `offSnapshot(preferences)`.
- **The runtime** (`machine.test.ts`, jsdom): the real Effect UI runtime
  through `startTuner`, against `tests/helpers/fakeAudioInput.ts` (a
  fake `getUserMedia`, `AudioContext` and analysers playing a sine, with
  counters and `holdPrompt()` to keep the permission prompt open): the
  input opened and closed, the readings on their clock, a crash reported
  with the Model and the microphone closed by the runtime.
- **The bridge's Effect UI half** (`defineMachine.test.ts`, jsdom): a
  machine of two numbers run for real: the first snapshot, a burst
  coming out as one, an event refused, the services built once per
  start, what is held closed on dispose and on a crash, the crash
  report's Model and Message.
- **The bridge's Svelte half** (`createMachine.svelte.test.ts`): a stub
  machine through `tests/helpers/MachineHost.svelte`, fake timers and a
  stubbed `requestIdleCallback`. Call testing-library's `cleanup()`
  before restoring stubbed globals in `afterEach`, or the unmount runs
  without them.
- **The component** (`TunerMachine.svelte.test.ts`): `vi.mock` the
  machine module with a stub that records what is sent and lets the test
  push snapshots; it checks what is drawn and that the component decides
  nothing.
- **The browser pass:** before a machine lands, every page it is on, in
  headless Chrome with a fake microphone file: the tool works, leaving
  by a link and by Back ends every microphone track, a `first-event` page
  requests nothing of the machine before the first event, and the DOM,
  classes, ARIA and computed styles match the old component.

## What Effect UI does that surprises

Taken from the code and from the record of the port's first attempt:
`docs/sveltekit-to-foldkit-playbook.md` in `kevinpeckham/ok-tuner-foldkit`,
"Foldkit became Effect UI" and "The embedded form on Effect UI" (a
scratch branch of this repository, 2026-12-05, never pushed). "The
playbook" below is that document.

- **Every module is marked unstable.** See the top of this file. The
  bridge rests on three things the playbook names: the host interface,
  the mount's `fallback`, and when `commit` runs.
- **A mounted program cannot be subscribed to.** A root has `model()`
  and `send`, and nothing that says the Model changed. The bridge hears
  the host's `commit` instead, a documented part of the host interface.
- **Snapshots coalesce.** The bridge publishes in a microtask after a
  `commit`, so a burst of events in one task comes out as the latest
  snapshot, not one per step. `onchange` hears what was seen.
- **`send` trusts its caller.** The bridge decodes each host event
  itself.
- **A failure brings its cause and nothing else.** Hence `trace`: a
  machine that leaves it out still runs, and its crash reports lack the
  Model and Message being handled.
- **A crash releases what the machine held.** The runtime ends a failed
  component's Subscriptions, so the microphone is closed without the
  bridge's help (the tuner's runtime test holds it). The Svelte half
  disposes of the crashed machine afterwards all the same.
- **A live resource needs no construct of its own.** It is a scoped
  Effect inside a Subscription's Stream. Its acquisition is
  uninterruptible, so a stop during the permission prompt cannot cancel
  it: the microphone is released once it has opened (the "DIFFERENCE:"
  tests).
- **A Subscription's Stream has no error channel.** A failure the
  person should read is an element of the Stream. A throw inside one
  (the tuner's analyser failing) crashes the machine.
- **A Subscription with a dependency is keyed by it** (`readings:40,true`,
  `input:2,null`), and a new value ends the old one, closing its Scope,
  before another starts. The tuner's input is keyed by the number of the
  start for that reason: every new start closes what the last one opened.
- **`Story.explore` cannot merge two records that hold an `Option`.**
  It merges records of plain data and treats an `Option`, a `Date` or a
  class instance as opaque. One `Option` at the top of the tuner's Model
  made every state it reached a new one: an exploration that had passed
  at depth 8 ran out of its budget of 10,000 states at depth 6. A value
  every state carries is `Schema.NullOr` (the tuner's `input`); an
  `Option` is kept for what only some states hold (a reading's
  frequency).
- **The mount is run synchronously** (`Effect.runSyncExit`), so the
  machine takes events as soon as `start` returns; the bridge's own
  queue covers the time before the script has loaded. It also means a
  `live` Layer cannot wait for anything while it is built: Effect
  refuses to run an asynchronous Effect synchronously, and `start`
  would throw. The tuner's is a `Layer.succeed` around closures and
  opens nothing until a Subscription asks.
- **After `dispose` or a crash nothing more comes out.** The Svelte half
  resets the snapshot to `initial` itself.
- **Effect UI's router can restore a saved Model** on Back and forward
  (`05_state/70_history-restore.ts`). No router is mounted here; the
  tuner says `restore: false` all the same, since a restored Listening
  would open the microphone with no press.
- **The guide asks for `exactOptionalPropertyTypes`** in `tsconfig.json`,
  beside `strict`. This app sets `strict` only, and the machines
  type-check as they stand. `defineMachine.ts` carries one cast: over
  its type parameters `Renderer.mount`'s requirements come out as
  `unknown`. Whether the flag would remove the cast was not tried.
- **A program with no view carries no renderer for HTML.** Effect UI's
  host is separate from its core, where Foldkit's renderer stayed in a
  machine's bundle. The playbook measured the difference (below); this
  code has not been measured yet.
- **Gone with Foldkit,** for a reader of older notes (the entries of
  `FINDINGS.md` that name Foldkit describe the machines before the
  port): a container needing an id, the 500 ms wait for a preserved
  Model in development, Ports, `withLive` and its `onCrash`, managed
  resources, `Runtime.hydrate`, and the lint plugin.

## The cost, measured (on Foldkit)

**Everything from here to the end of this file was measured while the
machines ran on Foldkit,** on the dates given, and is kept as the
record. One measure has been made since the port to Effect UI of
2026-12-09, from that day's production build (`.vercel/output`, the
chunk graph walked from the machine's chunk): the machine adds 72.9 kB
gzip (211.4 kB raw) to `/tuner` in four files the page does not
otherwise load, where Foldkit's added 102.8 kB gzip (309.6 kB raw) in
two.

The same day, `bun run perf:routes` on the `dev` branch's preview
deployment (a production build, v0.302.0's tree with the port) against
production as it stood that morning, on Foldkit. Two hosts, so the
control matters: `/metronome`, which has no tuner, painted 36 ms later
on the preview (240 → 276 ms), and a difference of that order is the
hosts'. Medians of five runs (desktop) and three (throttled phone):

| Measure                                    | On Foldkit | On Effect UI |
| ------------------------------------------ | ---------- | ------------ |
| `/tuner`, script on the wire               | 341.1 kB   | 307.1 kB     |
| Fetched by a press in the first moment     | 112.2 kB   | 78.5 kB      |
| `/tuner` press, first moment, desktop      | 42 ms      | 24 ms        |
| `/tuner` press, first moment, phone        | 985 ms     | 673 ms       |
| `/tuner` press, settled, desktop           | 19 ms      | 21 ms        |
| `/tuner` press, settled, phone             | 68 ms      | 61 ms        |
| Home page press, scrolled to, desktop      | 22 ms      | 20 ms        |
| Home page press, scrolled to, phone        | 91 ms      | 205 ms       |
| Five seconds of listening, script, desktop | 198 ms     | 165 ms       |
| Five seconds of listening, script, phone   | 650 ms     | 606 ms       |
| Heap while listening, desktop              | 12.5 MB    | 8.6 MB       |

One figure went the wrong way on the preview: the home page's press on
the throttled profile, 91 → 205 ms, the median of three runs on another
host. On production after the ship (v0.303.0 against v0.302.0, the same
host, the same day) it is 91 → 98 ms: the preview's figure was the
measure's own spread. Production's other figures, Foldkit to Effect UI:
`/tuner`'s script 341.1 → 307.4 kB; a press in the first moment 42 → 16
ms (desktop) and 985 → 685 ms (phone), fetching 78.5 kB where it fetched
112.2; a settled press 19 → 19 ms (desktop) and 68 → 106 ms (phone, the
one figure that rose, with the scrolled-to press on the same page at 67
→ 78 ms); five seconds of listening 198 → 163 ms of script (desktop) and
650 → 572 ms (phone); the heap 12.5 → 10.3 MB.

The one comparison that exists is the playbook's, from its spike of
2026-12-05: this bridge and this tuner rewritten on Effect UI in a
scratch branch of this repository that was never pushed, against the
Foldkit ones. They are that spike's numbers, by its own method, and do
not line up with the tables below:

| The spike of 2026-12-05               | On Foldkit                     | On Effect UI                          |
| ------------------------------------- | ------------------------------ | ------------------------------------- |
| The machine's script, gzip            | 105.4 kB                       | 72.4 kB                               |
| The framework's share of the bundle   | Foldkit 27%, renderer included | `effect/ui` 17%: no HTML host, no kit |
| A press as early as the button exists | 363 ms                         | 313 ms                                |
| Script time over 5 s of listening     | 611 ms                         | 541 ms                                |

The record, on Foldkit: on production builds served locally, headless
Chrome, empty cache, 2026-12-02 (the tuner, against `dev` at 1ee0f294):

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

## On production, before and after (2026-12-03, on Foldkit)

Measured against `www.stemshovel.com` an hour apart, v0.286.0 (the
original tuner) and then v0.287.0 (the machine, then on Foldkit), by
`bun run perf:routes` (`scripts/perf-routes.mjs`): headless Chrome on
the dev VM, an empty cache for every run, the median of five runs
("desktop": the VM as it is) or of three ("phone": Lighthouse's mobile
throttling, 1.6 Mbps and a CPU four times slower). A lab measure from a data center, not a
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
