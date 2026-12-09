# Foldkit machines behind Svelte components: design

2026-12-02, for Kevin. Status: **approved by Kevin on 2026-12-02** ("yes
amend the rule; proceed with your best recommendations"), with the
decisions at the end. Phase 1, steps 1 to 5, is built (see "As built"
under Phase 1). It follows a two-round spike on the local branch
`spike/foldkit-tuner-embed` and the playbook in
`kevinpeckham/ok-tuner-foldkit`
(`docs/sveltekit-to-foldkit-playbook.md`, "Embedding, not moving").

## The short answer

**Workable, and worth a pilot on the tuner. Not yet worth a commitment
beyond it.** A Foldkit program can hold a tool's state and decisions while
Svelte goes on drawing it, and the spike showed the result is the same
page: the same DOM, the same styles, the same props, the same behaviour.
What it buys is logic that is one pure function with tests in Node, states
that cannot contradict each other, a microphone that is open exactly while
the state says so, and a crash report with the state in it.

**It costs about 93 kB of script (Brotli) on a page, once,** for Effect
and Foldkit, and that is the whole argument against. It is paid again by
no second tool on the same visit: the spike's second machine added 1 kB.

**It changes a rule this repository already has.** See the next section
before reading further.

## What this changes in the record

`docs/effect-adoption.md` holds Kevin's rule for the client, of
2026-10-31: "a class adopts Effect when it has the shape (cancellation,
retry, timeout, a resource to release) and sits on a page that already
carries it, or the gain is worth the ~11.6 kB first copy; plain state
classes and components never do." A first client pilot had been reverted
the day before over +11.6 kB gzip on one page.

This design asks for about **106 kB gzip** on the tuner's pages: nine
times that copy. It would put Effect and Foldkit on `/tuner`,
`/practice-amp`, `/looper`, `/idea-recorder` and, unless the load is
deferred, the home page, none of which carry Effect today (measured: one
client chunk of 262 holds any Effect, the song page's).

So approving this is amending that rule, knowingly. The proposed wording
is under "Rules" below. If the answer to that is no, approach D below is
what is left, and it is not a bad one.

## What the spike showed

Two rounds on 2026-12-02, in a worktree, never pushed, in headless Chrome
only, signed out. The numbers are from production builds served locally.

- **The same tuner.** Against the original on the dev server: no
  difference in elements, classes, ARIA attributes or 37 computed styles
  (off, listening, list open; 1280 and 390 px), and the same behaviour on
  32 of 32 items compared. It replaced `Tuner.svelte` at all five call
  sites by changing one import, the Practice Amp's `source` and the
  floating panels included.
- **Leaving closes the microphone** by a link, by Back, by the host
  removing the component and on a hot update. A crash inside the machine
  left the page working, closed the microphone and produced one Sentry
  event with the Model attached (captured, not sent).
- **Bytes on `/tuner`, first visit:** 666.8 to 984.1 kB raw, 230.1 to
  335.7 kB gzip, 198.4 to 291.1 kB Brotli. Effect is 176 kB of the raw
  difference and Foldkit 133 kB, of which its renderer, unused here,
  cannot be shed in 0.170.0.
- **Speed, local and cold:** a press takes effect about 100 ms later than
  the original's, because the machine's script arrives after the page. A
  press before then is kept and replayed. While listening, about 14% more
  script time. Layout shift unchanged.
- **Effect 4.0.6 to 4.1.0,** which Foldkit requires: the same 6,412 tests
  and the same type check before and after.
- **This repository's own tools accepted it:** the formatter reformatted
  the Foldkit files and nothing broke, lint passed, 15 new tests ran under
  `vite-plus/test` with no setup. Fallow wants the machines' unused
  exports dealt with.

Not seen: a real device, Safari, iOS, the keyboard, a signed-in page, the
function's size and a cold start on Vercel.

## Goals

- A tool's state and every decision about it in one pure `update`, tested
  in Node with no browser, no audio and no Svelte.
- The component a drop-in: same props, same exported methods, same markup,
  server-rendered as now.
- The glue written once, so the second tool's component and machine hold
  only what is about that tool.
- A measured go or no-go after the pilot, by criteria fixed here.

## Non-goals

Each is deliberately out, not forgotten.

- Moving any page, route, form or remote function to Foldkit.
- Foldkit drawing anything. No `@foldkit/ui`, no Foldkit view.
- The audio engines themselves (`src/lib/audio/*`: the DSP, the Web Audio
  graphs, the workers). A machine decides when; the engine does.
- A package shared with OK Tuner. After parity the two tuners differ in
  six behaviours, and what is common is the bridge.
- A plan for every tool. One pilot, then one more, then a decision.

## Anti-goals

- State in two places. A component that keeps a `$state` of its own about
  the tool, or decides anything in its template, brings back the bugs
  this is for.
- Bytes on a page for a visitor who never touches the tool.
- A second code style that the house lint, format, Fallow and tests do
  not cover.
- Foldkit's Vite plugin as shipped (it turns every hot update into a full
  reload and rewrote 470 of this app's modules in the spike).

## Approaches considered

- **A. Leave the tools as they are.** No cost. The tuner works. What is
  given up is the testing: its rules (hover start, manual off, the hold)
  live across flags in a component and are covered only in a browser.
- **B. Foldkit draws the tool as an embedded element.** The first spike
  round. Works, but: 111 kB Brotli, no server rendering, a second
  styling path, lists painted behind a native popover, fixed ids that
  collide when a tool appears twice, and it needs a plugin. Rejected.
- **C. Svelte draws, Foldkit decides.** The second round, and this
  design. 93 kB Brotli, none of B's limits, no plugin.
- **D. The same split with no Foldkit: a tagged-union state and a pure
  `update` in plain TypeScript,** called from the existing `.svelte.ts`
  classes. No new bytes, no new dependency, and most of the testing gain:
  a pure function is a pure function. What it does not give: side effects
  as values a test can assert on, a resource tied to the state by the
  runtime and not by discipline, Schemas at the edge, the devtools'
  history of Messages, the Model in a crash report. Each can be written
  by hand, and then it is a small Foldkit of our own to maintain.

**Recommended: C, as a pilot with a gate, and D named as the fallback.**
C is what Kevin asked to explore and the spike supports it. D is where to
land if the gate says the bytes are not earning their keep.

## The design

**The machine.** One Foldkit program per tool under
`src/lib/machines/<tool>/`: `machine.ts` (Model, Message, `update`,
Subscriptions, managed resources), `snapshot.ts` (the pure function that
gives the server its first drawing, held to `init` by a test), and the
tool's own modules for anything live (`input.ts` for the tuner). It
imports this app's pure modules (`audio/pitch.ts`, `constants/tunings.ts`,
`utils/tunerPreferences.ts`), not copies. It has no view.

**The edge.** Two things cross it, each with a Schema: a snapshot out, on
one Port, sent only when it changes; and what the person did in, as one
tagged union on one Port. A live object (the tuner's `source`, an audio
node) is handed in when the machine starts, through a closure.

**The bridge,** in `src/lib/machines/`, host infrastructure:

- `defineMachine.ts`, the Foldkit half: a machine's parts in, a `start`
  function out.
- `createMachine.svelte.ts`, the Svelte half: `createMachine({ load,
  initial, flags, live, id, feature, onchange })` returns `{ snapshot,
  status, send }`. It owns the import in the browser, the queue of early
  events, `dispose`, the reset after a crash and the Sentry report.

**The component,** in `src/lib/components/`, keeps the original's
template and reads `machine.snapshot` where it read its own `$state`. No
`$effect`.

**When the machine's script loads.** By default when the browser is idle
after the page has drawn, and at once on the first event. Where a tool is
only one of several things on a page (the tuner on the home page), on the
first event only: the server's drawing is complete without it, and a
visitor who never touches it downloads nothing. This is the one part of
the design the spike did not measure: it loaded on mount.

**The plugin.** None in a build. For development, a wrapper of about
twenty lines in `vite.config.ts` that limits Foldkit's plugin to the
Foldkit files under `src/lib/machines/` and is off unless an environment
switch asks for it: it brings the devtools and a Model that survives an
edit, keeps Svelte's hot reload and rewrites no other module.

## Rules, if this is approved

For `CLAUDE.md` and `docs/effect-adoption.md`'s decision record:

- **The client rule, amended.** A tool may be backed by a Foldkit machine
  when its hard bugs are about state and time in the browser (it has
  states that can contradict, a clock, and something live to hold open),
  and the page either already carries a machine or the tool is the reason
  people open that page. Everything else on the client stays as the rule
  of 2026-10-31 has it.
- **A machine-backed component decides nothing.** It reads the snapshot,
  sends events, and holds no `$state` about the tool. One or two display
  values worked out from the snapshot are fine. A house rule in
  `fallow-rules.json` warns on `$state` in such a component, if Fallow
  can express it, and a test does if it cannot.
- **Nothing under `src/lib/machines/` is imported statically by a
  component or a route.** The bridge loads it. A test holds that.
- **Foldkit's own lint runs over `src/lib/machines/`** as part of
  `bun run lint`.
- **`foldkit` is pinned exactly,** and upgraded with Effect in one change,
  never by a range: Foldkit asks for `effect ~4.1.0`, so from here the
  server's Effect version moves when Foldkit allows it.
- **Tests:** Story tests for every rule in `update`, a test of the first
  snapshot against `init`, component tests with a stub machine, and
  whatever browser tests touch the tool today, unchanged and passing.

## The plan

### Phase 1: the pilot, the tuner (three to four days, then two weeks on dev and staging)

1. Effect to 4.1.0 and the `foldkit` dependency, as its own commit, with
   the full suite before and after.
2. The bridge as real code, with its tests: the loose types the spike
   left inside `defineMachine` tightened, the silent "container has no
   id" failure caught, the load policy above.
3. The tuner's machine written from today's `Tuner.svelte` (eleven
   tunings since v0.286.0), with a Story test for each rule, and the
   three behaviours the spike read and did not run settled: `stop()`
   while starting, an empty A4 field, a moment of "starting" with a
   `source`.
4. The component swapped in at the five call sites. `Tuner.svelte` kept
   for one release, unrendered, then removed.
5. Measured again on a production build: bytes per page, the delay
   before a press takes effect, the home page with the deferred load.
6. To `dev`. Kevin tries it on a phone and in Safari. Then `staging`,
   then `main`, each on Kevin's word, as any change.

#### As built (2026-12-02)

Steps 1 to 5 as planned; `docs/machines.md` is the reference. Where the
build differs from the text above, or the text left it open:

- **Two deliberate differences from `Tuner.svelte`,** both defects there,
  each a Story test named "DIFFERENCE": `stop()` while the permission
  prompt is open now wins (the original went on to open the microphone
  and listen, and never closed it), and an emptied A4 field keeps the
  last A4 (the original read every string as 0.00 Hz and saved
  `"a4":null`). The third behavior the spike only read, a moment of
  "starting" with a `source`, matches: the machine passes through
  Starting within one task and no frame paints it.
- **`status`** is `idle`, `loading`, `running`, `crashed` or `stopped`. A
  script that fails to load or start is a crash too, reported once.
- **`withLive`** is how a machine gets its live objects: called once per
  start with the host's `live`, it returns the managed resources built
  around them and an `onCrash` that closes whatever is open, because
  Foldkit releases nothing on a crash.
- **`send(event, { load: false })`** queues without loading, so a host's
  `stop()` never fetches the script. `loadOn` is a prop of
  `TunerMachine.svelte`; only the home page sets it (`"first-event"`).
- **The `$state` rule is a test,** in
  `src/lib/utils/staticMachineImports.test.ts` with the static-import
  gate, not a Fallow rule.
- **In development, without the plugin,** a stand-in in `vite.config.ts`
  answers Foldkit's request for a preserved Model, which otherwise
  delays every start by 500 ms and warns. The plugin itself, under
  `FOLDKIT_DEV=1`, is limited to the machines' Foldkit files, and its
  devtools overlay is left out (SvelteKit cannot inject it).
- **Fallow:** `Tuner.svelte` carries a `fallow-ignore-file unused-file`
  with its reason until it is removed, and `TunerMachine.svelte` an
  ignore for the template complexity it inherits unchanged.
- **The measurements of step 5** are in `docs/machines.md`, "The cost,
  measured".

#### On `dev` (2026-12-03)

Step 6 began: the branch went onto `dev` as v0.287.0, the same tree as
built, regrouped into seven commits. Checked on the way, in headless
Chrome only:

- **The five pages,** on the dev server (the Idea Recorder signed in)
  and on the Vercel preview's production build: the machine's script
  loads when the browser is idle on `/tuner` and only on the first press
  on the home page (two scripts fetched by that press), On opens the
  microphone and the meter moves, Off and leaving the page by a link
  stop every track, and nothing throws. The original tuner gave the
  same answers the hour before.
- **A cold start,** one sample each on a fresh preview deployment's own
  URL: `/tuner` first answered in 4.6 s before the change and 3.1 s
  with it, then in about 0.15 s on both. No sign that the larger server
  chunk costs anything.
- **A Model that survives an edit** under `FOLDKIT_DEV=1`: it does, by
  a full reload, and the preserved state can reach another page
  (FINDINGS.md, 2026-12-03).

#### On `staging` and `main` (2026-12-03)

Shipped the same day on Kevin's word, v0.287.0: the gate's two weeks
run from 2026-12-03 and it is read on or after 2026-12-17. Production
was measured before and after (`docs/machines.md`, "On production,
before and after"; `bun run perf:routes`). Against the gate as written:

- **The home page's first visit no heavier:** holds (701.1 → 700.3 kB
  of script on the wire).
- **`/tuner` no heavier than the spike measured:** 110.8 kB more on the
  wire, where the spike's difference was 92.7 kB Brotli of the app's
  own script: the same order, measured differently.
- **A press within 150 ms of the original's:** holds on `/tuner` (about
  10 ms more). On the home page it is 80 to 165 ms more on a fast
  connection and four to nine seconds on a throttled one, with nothing
  drawn meanwhile. This is the criterion at risk. Kevin approved the
  remedies the same day and v0.287.1 has them (`docs/machines.md`,
  "After the remedies"); production is to be measured again once it is
  there.
- **No new Sentry issue from the tuner:** none in the first hour; the
  baseline is in `docs/machines.md`.
- **Parity on a real phone, Safari and the keyboard:** Kevin tried it
  in Safari and on an iPhone on 2026-12-03 ("tuner works well in both
  locations"). An Android phone and the keyboard are not yet seen.

The spike's branch and the two build branches, local only, were deleted
with their worktrees the same day, on Kevin's word (decision 4 below).

### A second pass, after Phase 1

Kevin, 2026-12-02: "there were some a11y and usability improvements made
in the standalone tuner that should also be included perhaps in a second
pass". Phase 1 is strict parity with `Tuner.svelte`. Once it lands, OK
Tuner's improvements are offered to Kevin one by one, each for a yes or
a no:

- one live region that speaks the note and which way it is off;
- controls named by their content;
- string chips read with their octave, and a sharp as a word;
- the waiting and failure lines on the tuner's screen, so the page does
  not move;
- a missing, a busy and an unplugged microphone each told apart;
- saying what the tuner is waiting for during the permission prompt;
- contrast measured;
- the detector's floor low enough for a five-string bass's low B.

The reasons for each are in `~/projects/ok-tuner-foldkit/FINDINGS.md`.
Where the two tuners differ by decision and not by quality (OK Tuner
starts only from On / Off; Stem Shovel's own page starts on hover),
Stem Shovel's behavior stays unless Kevin says otherwise.

### The gate, after two weeks

Go on to Phase 2 only if all of these hold. Otherwise revert the swap
(one import per call site) and take approach D for the tuner.

- Parity: every row of the spike's table "same", the keyboard and a real
  iPhone and Android phone included.
- No Sentry issue from the tuner that the original did not have.
- The home page's first visit no heavier than today, and `/tuner` no
  heavier than the spike measured.
- A press takes effect within 150 ms of the original's on a production
  build.
- Kevin finds the machine's tests and a crash report with the Model in it
  worth the second way of writing state. This one is a judgement, and it
  is his.

#### The gate, read early (2026-12-09)

Kevin called time six days in, before the tuner's next changes (an input
picker, which is the machine's to make). The evidence, criterion by
criterion; the decision is his and is recorded under it once made.

- **Parity.** Safari and an iPhone: Kevin, 2026-12-03 and since. The
  keyboard, 2026-12-09 on dev: the switch answers Enter and Space, the
  tuning's list opens and chooses by the arrow keys. The original and
  the machine's component disable the same controls at the same times
  (`disabled={starting}` on the switch, `disabled={!running}` on the
  tuning and the settings), so they share one flaw: the switch is
  disabled while it starts, the browser takes the focus off a disabled
  button, and a second key press goes nowhere until the player tabs
  back. Same as the original, and worth fixing in whichever stays. An
  Android phone: still not seen by anyone.
- **No Sentry issue from the tuner that the original did not have.**
  None. No event has ever carried the tuner's tag (no crash of the
  machine reported), and no issue was seen on `/tuner`, `/practice-amp`,
  `/looper` or `/idea-recorder` since 2026-12-03. Two issues were first
  seen in the window: the Svelte keyed-list error on the home page
  (2026-12-05, the day of a Svelte bump; its stack is Svelte's `each`,
  nothing of the tuner's) and one from a throwaway page on the dev
  server. The traffic behind this is small: `/tuner` one visitor,
  `/looper` two, `/practice-amp` one and the home page 31, in six days.
- **The home page's first visit no heavier.** Lighter, by other work:
  438 kB of script where the original's visit had 701, and it requests
  nothing of the machine until the tuner scrolls into view.
- **`/tuner` no heavier than the spike measured.** 341 kB of script on
  the wire where the original had 270: 71 kB more, under the spike's 93
  to 111.
- **A press within 150 ms of the original's** (`bun run perf:routes`,
  production, v0.286.0 against v0.302.0, medians): on a settled
  `/tuner` 16 → 19 ms (desktop) and 39 → 68 ms (throttled phone); on the
  home page, scrolled to and pressed, 22 ms and 91 ms where the
  original's presses there were 21 to 34 and 86 to 127. One case is
  outside it: `/tuner` pressed in its first moment on the throttled
  profile, 40 → 985 ms, the wait for the machine's 112 kB, once; the
  button says "Starting…" within 20 ms. Five seconds of listening costs
  198 ms of script where the original's cost 106 (desktop), 650 against
  442 (phone).
- **Kevin's judgement** of the tests and of a crash report with the
  Model in it. What there is to judge: 91 tests over the machine, its
  input and the bridge (29 of them Story tests of `update`), and twelve
  changes made to the tuner through them in six days (the second pass's
  eight, three detector fixes, one of the remedies). No crash report
  exists to look at: the machine has not crashed in the field.

What a "no" would cost has changed since the gate was written. The
original `Tuner.svelte` has not had the second pass or the fixes: the
swap back is still one import per call site, but it would undo those
twelve changes, or approach D would have to carry them across. The
tuner is 1,127 lines as a machine, its component and its input, with
426 more in the bridge every machine shares, where the original was
413 in one file.

#### Decided, 2026-12-09

Kevin, on the reading above:

1. **The gate is passed.** The tuner stays on its machine. The original
   `Tuner.svelte` is removed, as the pilot planned for a pass.
2. **Phase 2 is on hold.** The metronome is not ported until Kevin says.
3. **Foldkit is retired, and the machines move to Effect UI,** its
   successor, which ships inside `effect` from 4.2.0 (`effect/ui`).
   Kevin: Effect UI is still changing and an upgrade may break its API,
   and it is where the project is headed and the direction for the
   instruments. The tuner was moved the same day, from a spike of
   2026-12-05 on this repository (the bridge's machine half, the
   machine, its input and their tests, on `effect` 4.2.0; everything
   above the bridge untouched). The record of the move is in
   `docs/machines.md`; what follows in this document about Foldkit is
   the pilot's history.

### Phase 2: a second, small machine (two to three days)

The metronome: `metronome.svelte.ts` is 152 lines and its component 180,
it has a clock and a running state, and four of the six pages it is on
already carry the tuner. It tests the claim the pattern rests on: that the second
tool costs its own code and nothing else, in bytes and in lines.

### Phase 3: one at a time, each its own decision

The looper, the practice amp, the drum machine, the chord player and the
piano are each a thousand lines or more of state around an engine. None
is planned here. Each would start from its own short design, and from a
bug or a rule in that tool that the present code makes hard to test.

## Risks

- **Foldkit is before 1.0 and moves fast.** Ports and `embed` are what
  this rests on. An API change there is the bridge's to absorb, in two
  files, which is the reason the bridge exists.
- **Its renderer is dead weight here,** about half of Foldkit's share. If
  a later release can leave it out, the cost falls by perhaps a fifth.
  Worth raising with Foldkit.
- **Effect in lockstep.** The server's Effect code now upgrades when
  Foldkit's peer range allows.
- **Two idioms.** The bridge hides the wiring, not the idea. Whoever
  changes a machine reads `FOLDKIT.md` first.
- **The spike was one tool, in one browser, in one day.**

## What is left to the builder

The names inside the bridge, the exact shape of the snapshot, how the
idle load is scheduled, the Fallow rule's wording, and the layout of the
tests, within the rules above.

## Decided, 2026-12-02

Kevin approved the design and left the open points to the
recommendations in it:

1. **The client rule is amended,** at this cost: about 106 kB gzip where
   the rule allowed 11.6. The wording under "Rules" goes into `CLAUDE.md`
   and the decision record with the pilot.
2. **On the home page the machine loads on the first event only.**
   Amended by Kevin on 2026-12-03, after production was measured: the
   home page fetches it as the tuner scrolls into view (v0.287.1), so a
   visitor who never gets that far still downloads nothing and the
   first press does not wait for it.
3. **The gate's numbers stand** as written.
4. **The spike branch is kept** until Phase 1 lands, then deleted.
