# Findings

Gotchas and insights from working on this code: what a package, a
browser API or a tool did that was not obvious, and what to do about it.
Add an entry whenever one surfaces (CLAUDE.md, "Working agreement").
Newest at the top of each section; say where the lesson came from so
the code can be found. Things the repo already documents as conventions
belong in CLAUDE.md or docs/, not here.

## Fallow 3 to 4: what its migration leaves to you (2027-01-02)

- **The gate can go quiet.** Fallow 4 lowers complexity, duplicate exports, unresolved imports and others from error to warning, and a warning does not fail `fallow audit`. `fallow migrate v4` says so in a note; `--preserve-v3-defaults` keeps them but writes all seventy-odd rules out. `.fallowrc.json` sets back only the ten that were lowered. Checked by running both versions over one deliberately bad change: the same eight findings, both exit 1.
- **An exported type used only in its own file now counts as unused** (8 findings became 247). `ignoreExportsUsedInFile: { "type": true, "interface": true }` restores the old reading.
- **Optional chaining now counts towards cyclomatic complexity**, so the full report lists 548 functions where it listed 524. The audit compares both sides with the same version and is not affected.
- **`duplicates` is `duplication`**, `fallow dupes` is `fallow duplication`, and `fallow list` is `fallow project info`.

## The package round of 2027-01-02: TypeScript 7, oxfmt 0.84, jsdom 31, Dependabot

- **TypeScript 7 works now, with two configurations.** svelte-check 4.8 reads Svelte files under TypeScript 7 through `@sveltejs/ts-content-mapper`, named under `contentMappers` in the tsconfig. Oxlint 1.99 refuses a tsconfig that has it ("requires --runExternalCode"; support is a draft, oxc-project/oxc#30721). So `tsconfig.svelte.json` carries the mapper for `bun run check`, and `tsconfig.json` with the stand-in `src/svelte-modules.d.ts` serves the linter. When Oxlint takes content mappers, fold the two back into one.
- **A formatter can change what a page says.** oxfmt 0.84 broke long lines inside inline elements, and a line break there is a space: the Circle of Fifths' labels gained them. Comparing the compiled output of every reformatted component before and after found 3 of 199 that differed. Put such text in one expression.
- **jsdom 31.3 captures pointers for real** and refuses a synthetic pointer's id, so `tests/setup-components.ts` stubs `setPointerCapture` and `releasePointerCapture` once for all. Its animation frames also wait on `setTimeout`: with fake timers, Svelte's `tick()` needs `shouldAdvanceTime: true`.
- **Dependabot does not read `bun.lock` version 2**, so GitHub shows only direct dependencies: 5 alerts where `bun audit` listed 64. Trust `bun audit`.
- **The dev server must be restarted after an upgrade.** It restarts itself on a changed `package.json`, but inside the same process, where modules already loaded stay loaded: every page answered 500 ("does not provide an export named …") until the unit was restarted. Jobs go to port 5173 in dev, so a second dev server's renditions wait on that one too.

## A Svelte keyed each that grows while it mounts can break the page for good (2027-01-02)

The home page's Dawn demo mounted `StudioTimeline` on the engine's empty song and loaded the real one in `onMount`, so the ruler went from 30 ticks to 89 in the same flush. On a first visit that works. On a return to the page, with the component's code already imported, Svelte (5.63, and the version before it) threw "Cannot read properties of undefined (reading 'e')" from `reconcile` in `each.js`, over and over: the timeline stayed on the empty song and the page's later updates, the demos below included, never landed. Waiting for the navigation with `settled()` did not help. Drawing the timeline only once its data is in did. To find which each it is, rewrite `each.js` in flight with Playwright's `page.route` and log the anchor's parent.

## A closed `AudioContext` does not throw (2027-01-02)

Every node made in one is accepted with a console warning ("… is not useful when context is closed"), `resume()` only rejects, and `currentTime` stands still, so an engine holding one looks like it is running. An instrument lent a host's context must hear it close (`statechange`, then `state === "closed"`): `audio/whenContextCloses.ts`.

## An engine that keeps its `AudioContext` before the awaits that build on it is stuck after one failed start (2026-12-16)

From Sentry STEM-SHOVEL-2M: a visitor's request for
`/worklets/track-capture.js` was answered 429 by Vercel's firewall, and
Chrome turned that into an `AbortError` from `audioWorklet.addModule`.

- **The guard and the assignment disagreed about what "open" means.**
  `open()` returned early when `#ctx` was set; `#openNow` set `#ctx`
  first and awaited the worklets after. One rejection left a context
  with no graph, and every later `open()` answered as if the engine were
  open: the recorder (and the looper, same shape) stayed dead until a
  reload. A failed start must put back whatever the guard reads, here
  by closing the context and clearing the field (`#build(ctx)` inside a
  try in both engines).
- **`void engine.open()` on a pointer-down is an unhandled rejection
  waiting for a bad network.** The early open only warms the engine;
  the action pressed opens again. It is `warm()` now, which catches.
  The presses nobody awaits (`toggle()`, arming a track, Open on an
  input, a preview) go through `utils/orNotify`, which shows the
  failure; a bare `void work` in a handler is the thing to look for.
- **A promise kept per context must forget a rejection.**
  `stereoFill.ts` and the calibration in `inputs.svelte.ts` kept the
  `addModule` promise in a `WeakMap` by context, so one refused load
  stayed refused for that context's life. `utils/addModuleOnce` drops a
  load that fails. The amp's gate and the streaming voice keep their
  `false` on purpose: each has a fallback for the context.
- **Catching the failure hides it from Sentry**, so the engines report
  it themselves (`utils/reportAudioStart`, one warning under one
  fingerprint), as the uploads do for dropped transfers.
- **What the firewall does today, read on 2026-12-16** (`vercel api
  /v1/security/firewall/config/active`; the connector has no firewall
  access, and the config holds the smoke-test token, so print shapes,
  never values). The managed bot protection is in `log` mode since
  2026-11-07, not `challenge` as docs/security.md said: a plain curl
  from the VM answers 200. What challenges is a custom rule named
  "Sign -in Checks by Location": despite the name it has one
  condition, the continent is not North America or Europe, and no path,
  so it challenges every request from elsewhere, static files included.
  The visitor behind STEM-SHOVEL-2M was in Asia, 14 seconds into a
  fresh visit whose own POSTs had passed, when the worklet's request
  got the 429. Whether a worklet's request rides the visitor's solved
  challenge could not be tried from here (the VM and Browserless are
  both in the allowed continents); the event says it did not. Kevin
  had the rule limited to the sign-in paths on 2026-12-17
  (docs/security.md, "The sign-in check by location").
- **A firewall challenge can only be put on a path whose page is
  challenged too** (2026-12-17, from limiting that rule). Only a
  document navigation solves a checkpoint; a challenged `fetch` gets a
  429 for good, and the solved session lasts an hour (Vercel's
  "Firewall concepts"). So `/api/auth/` as a whole could not join the
  rule: sign-up, the password reset and the security settings post
  there from pages that are never challenged. What saves an in-app
  click on Sign in is SvelteKit: when `/sign-in/__data.json` is
  refused, the client (3.4.1) cannot build the root error page either,
  because the root layout has server data, and falls back to a
  document navigation. A root layout without server data would show
  the error page instead.
- **Playwright does not show a worklet module's request** (1.65.1,
  headless Chromium, the dev server): neither `page.route` nor the
  context's `request` event saw `addModule`'s fetch, though the modules
  loaded. To refuse one in a probe, wrap
  `AudioWorklet.prototype.addModule` in `addInitScript` and reject with
  a `DOMException` named `AbortError`
  (`.screenshots/recorder-failed-start.mjs`), and count contexts by
  subclassing `window.AudioContext`.
- **A Vitest hook that returns a function has it run as its cleanup.**
  `beforeEach(() => mock.mockReset())` returns the mock itself
  (`mockReset` is chainable), so the mock is called after every test;
  harmless until one test gives it an implementation that throws, and
  then that test fails with the mock's error though the code under test
  caught it. Write the hook with a block (`reportAudioStart.test.ts`;
  `reportUploadDrop.test.ts` still has the short form).
- **Testing an escaped rejection in Vitest:** listen with
  `process.on("unhandledRejection", …)` inside the test and assert the
  list is empty after a short wait; watched failing against a `warm()`
  with no catch (`studio.svelte.test.ts`).

## `swamp serve` keeps the behavior types it loaded at start: a changed type needs the unit restarted (2026-12-16)

The Sentry triage's nightly run of 2026-12-15 was marked failed with
"Duplicate data instance name 'triage-…'", the fault fixed in
`extensions/behaviors/sentry_triage.ts` on 2026-11-29. The fix had
never run on the schedule: `swamp serve` (the user unit
`swamp-serve-stem-shovel`) had been up since 2026-11-22 and still ran
the type as it was that day. The failed run's Markdown was saved under
the old name, while the source and the compiled bundle on disk
(`.swamp/bundles/<hash>/sentry_triage.js`, rewritten 2026-12-06) both
had the new one, and no other copy of the type exists on the machine.
Every scheduled night that diagnosed something between 2026-11-25 and
2026-12-15 failed this way; quiet nights passed, so most days looked
fine.

- **A new `version` on the type does not make a running serve reload
  it.** The commit of 2026-12-06 bumped the version on that belief and
  changed nothing: the bundle's path is the same for every version, and
  serve did not read it again. The other types looked current only
  because serve first loaded each after its last change.
- **A command-line run proves nothing about the schedule.** `swamp
  workflow run` and `swamp behavior run` load the bundle fresh in their
  own process, so a fix can pass by hand for weeks while the schedule
  runs the old code.
- **After changing a file under `extensions/behaviors/`:** `systemctl
  --user restart swamp-serve-stem-shovel` when no run is active (`swamp
  run history --active`), then read the unit's log for the three
  "Registered schedule" lines. To tell whether serve is older than a
  type: compare `systemctl --user show swamp-serve-stem-shovel -p
  ActiveEnterTimestamp` with the bundle's modification time.
- **Proving a record-writing triage run without paying for a
  diagnosis:** a scratch definition with a window wide enough to hold an
  issue that already has a record (`swamp behavior create
  @kevin/sentry-triage <name> --global-arg hours=72`), run with the
  record's file touched during the run (the method keeps records
  modified since it started; `sentry:diagnose` skips an issue with a
  record, so no model is called), then `swamp behavior delete <name>
  --force` and the file's time put back. That run succeeded on
  2026-12-16 with `triage-<id>` and `record-<id>`, the first time the
  fixed code wrote a record.

What is still unproven: a scheduled run that diagnoses something under
the restarted serve. Running through serve by hand (`--server`) needs a
server token, which no one has minted on the VM.

## Better Auth's magic-link plugin: three things it does not say up front (2026-12-12)

From adding emailed sign-in links (docs/auth.md, "Sign-in links"),
better-auth 1.7.28; each was read in the plugin's source under
`node_modules/better-auth/dist/plugins/`.

- **A magic link skips two-factor.** The two-factor plugin's hook
  matches `/sign-in/email`, `/sign-in/username` and
  `/sign-in/phone-number` only (`signInPaths` in `two-factor/index.mjs`);
  `/magic-link/verify` makes a full session with no challenge. A user
  with two-factor on must not be sent a link: ours gets a note instead
  (`utils/magicLinkPlan.ts`).
- **Opened by an unverified user, a link deletes their password.**
  `magic-link/index.mjs` calls `revokeUnprovenAccountAccess` for a user
  whose `emailVerified` is false: every `auth_account` row and session
  the user had goes, on the reasoning that nothing set before the inbox
  was proven can be trusted. Right for an account someone else squatted;
  for a user who signed up with a password an hour ago it is a lost
  password. Ours gets the verification link instead.
- **A direct `auth.api.magicLinkVerify` call needs a `baseURL`.** The
  endpoint builds its redirects with `new URL(path, ctx.context.baseURL)`.
  With `baseURL` unset (our dev and staging, where each request infers
  it in the HTTP handler) a direct call has none and throws `TypeError:
  Invalid URL`, which reads as a refused token if the catch is broad.
  Production pins `baseURL`, so the same code works there and nowhere
  else. Found by planting a token on dev and walking the path
  (`.screenshots/sign-in-link-real.mjs`); the fix was to redirect the
  browser to the plugin's HTTP address. `signOut` and `getSession` never
  build a URL, which is why direct calls had always worked here.
- **Also:** `sendMagicLink` is called for every address asked for,
  account or not, and awaited by the request, so sending inside it tells
  by timing who has an account: decide and send after the response. And
  the verify address spends the token on a GET, which a mail scanner
  that opens links will do before the person: send the link to a page of
  your own with a button.

## A build on the VM beside the running dev server (2026-12-11)

- **`bun run build` can fail on a folder of the dev server's.** Once,
  cutting v0.305.0: `error during build: ENOENT … stat
  node_modules/.vite/deps_temp_<hash>/package.json`, after every chunk
  was written. The dev server (the `stem-shovel-dev` unit, same checkout)
  was re-optimizing its dependencies, which it does in a `deps_temp_*`
  folder it then renames, and the build's walk of `node_modules` met the
  folder as it went. Nothing is wrong with the code: run the build
  again. Vercel's builds have no dev server beside them.

## Effect UI's `Story.explore` and a Model with an `Option` in it (2026-12-09)

- **`Story.explore` merges only records of plain data.** An `Option`, a
  `Date` or a class instance is opaque to it, and a record holding one
  merges only with a record holding the same object. The tuner's Model
  gained one `Schema.Option` at its top level (the input chosen by hand)
  and the exploration that had passed at depth 8 ran out of its 10,000
  states at depth 6: every state it reached counted as new. The error
  only says the budget ran out; the rule is in the comment on
  `Story.explore` in `effect/dist/ui/testing/Story.d.ts`. A value every
  state carries is `Schema.NullOr`; an `Option` is fine for what only
  some states hold (`machines/tuner/machine.ts`, `input`). Found adding
  the tuner's Input menu.
- **A wider set of messages wants its own, smaller depth.** Six more
  messages at depth 6 took four seconds a run and timed out in a full
  suite; the tuner's tests explore the original nine at depth 8 and the
  fifteen at depth 5.

## A `disabled` button drops the keyboard's focus (2026-12-09)

- **Disabling the button that was just pressed loses the person's place.**
  The tuner's switch was `disabled` while the tuner started: in most
  browsers the focus then falls to the document, and the next Tab starts
  from the top of the page. `aria-disabled="true"` says the same to a
  screen reader and keeps the focus; the press must then be ignored by
  the code (the tuner machine ignores one while it starts). jsdom keeps
  the focus on a disabled button, so a component test must assert the
  attribute, not `document.activeElement` alone
  (`TunerMachine.svelte.test.ts`). From the tuner pilot's gate review.

## Foldkit became Effect UI, inside `effect` (2026-12-09)

- **Effect UI is not a package of its own.** It ships inside `effect`
  from 4.2.0 as `effect/ui` (`effect/ui/html`, `effect/ui/kit`,
  `effect/ui/testing`); npm's `effect-ui` is an unrelated library.
  Foldkit 0.x gets critical fixes only and held `effect` at `~4.1.0`.
  Its documentation is in the package, written for agents:
  `node_modules/effect/ai-docs/src/90_ui/`. Read that before a web page.
- **Every `effect/ui` module is marked unstable.** An `effect` bump can
  break the machines: run their tests on every one. The bridge's machine
  half (`machines/defineMachine.ts`) is the only file that imports
  `effect/ui`'s runtime, so that is where a break is absorbed.
- **The move was the bridge's to make.** Nine files changed (the
  dependencies, the Vite configuration, the bridge's machine half, the
  machine, its input and their tests); nothing above the bridge did. A
  spike made four days earlier, on a tree five releases old, applied to
  `dev` with no conflict but the lockfile's.
- **Where the record of the first port is:** OK Tuner's
  `docs/sveltekit-to-foldkit-playbook.md`, "Foldkit became Effect UI"
  (what got better, what is missing: no Listbox in the kit, no lint
  plugin, no hook for an unhandled failure), and this repository's
  `docs/machines.md`.
- **The crash-report tests of `createMachine` failed once,** on the
  first run straight after `bun install`, and passed on every run after.
  They wait a fixed number of ticks for a dynamic import of the Sentry
  module (`settle()`); a cold module cache can take longer. Not fixed
  here: if it recurs, wait on the call instead of on ticks.

## A plain grid's column will not shrink below its widest row (2026-12-09)

- **`grid` with no columns has one `auto` column**, and an `auto` track's
  least width is its items' min-content. A row of text that cannot wrap
  (`truncate`, a long file name, a date) is as wide as it is long by that
  measure, whatever `min-w-0` its own flex parent gives it, so the column,
  and with it every row, is wider than the box on a phone: the song
  page's mixes were 446 px in a 332 px box. The overflow shows only where
  the box is narrower than the longest row, so not on a desktop.
- **`grid-cols-1` is the fix**: `repeat(1, minmax(0, 1fr))`, a least width
  of nothing. It has to be on every grid between the box and the row (a
  section that is a grid, the list inside it that is one too).
  `StemPlayer`'s root has had it for the same reason.
- **Find it by listing what crosses the screen's right edge**, outermost
  first (`.screenshots/mixes-phone.mjs`): the page itself may not scroll
  sideways (a clipped panel hides it), so `scrollWidth` says nothing.

## A popover's `max-height` in percent is the room beside its anchor (2026-12-09)

- **With `position-area`, a percentage resolves against the anchor
  area**, the cell of the grid the anchor cuts the viewport into, so
  `max-height: calc(100% - 0.5rem)` is "the room on this side of the
  button" with no script, and it follows a scroll or a resize. `vh` is
  the window's height, which the room is not: a menu allowed
  `calc(100vh - 2rem)` in a 200 px area overflowed it, off the window's
  foot below its button, or (above it) pushed down over the button by
  the browser, which will not let it leave the top. In a browser without
  anchor positioning the popover is `fixed` with no area, and 100% is
  the window: a looser cap, still a cap.
- **A popover held short measures as fitting.** Choosing its side from
  `getBoundingClientRect()` then keeps it on the cramped side for good:
  100 px below, 500 above, and the menu sits below at 100 px, scrolling.
  Choose by `scrollHeight` (plus the borders, `box.height -
  clientHeight`). `watchPopoverSides` in `utils/anchorFallback.ts`.
- **An `!important` class beats an inline style without it.** A first
  attempt wrote the room as an inline `max-height`; the stem menu's
  `!max-h-[…]` won, silently. Read the computed style, not the attribute
  (`.screenshots/menu-styles.mjs`).

## An icon in a line of text has no width, and a readout as wide as its text moves its neighbors (2026-12-09)

- **An icon class sets no `display`.** `presetIcons` here has no
  `extraProperties`, so `i-ph-…` gives a size, a mask and a color and
  nothing else. As a flex or grid item the span is blockified and shows;
  in a line of text it is `display: inline`, where width and height do
  not apply: zero wide, unseen. The check mark after "streamed" in the
  player's status line had never shown. Add `inline-block` to an icon
  that sits in text. (Not set for every icon in `uno.config.ts`: icons
  that are unseen by this accident elsewhere would all appear at once,
  unreviewed.)
- **`vertical-align` on an inline span makes the line taller.** The same
  span had `align-[-2px]`: an inline box is as tall as the line's
  `line-height`, so moved 2 px down it sticks 2 px out of the line box
  and the line grows by that, whether or not anything is drawn. An
  `inline-block` of 1em moved the same 2 px fits inside. Found with
  `.screenshots/status-line.mjs`, which hides each child of the line in
  turn and reads the line's height.
- **A number that grows a digit can wrap the row it is in.** The
  transport's readout went from "1 | 1" to "23 | 1" at the first seek,
  and in a `flex-wrap` row with a few pixels to spare the last item
  dropped to a second line: 50 px of movement for everything below.
  `tabular-nums` keeps digits one width but does not hold the count of
  them. Reserve the widest text the element will show (`widestPosition`,
  drawn by an unseen `::before` from a `data-` attribute, so the
  element's own text stays what a test and a screen reader read).
- **To find what moved a thing, log its place every frame.**
  `.screenshots/row-shift-gestures.mjs` records, on each animation
  frame, the element's page position and the height of everything before
  it in the document, and names what changed. A layout that depends on
  the window's width does not reproduce at another one: the browser
  tests run at 1500 × 1000 (`playwright.config.ts`), and 1280 showed
  nothing.

## Vercel Skew Protection can hold a browser on an old deployment through a reload (2026-12-09)

- **Skew Protection was on for this project** (`skewProtectionMaxAge`
  43200, twelve hours; read with `vercel api /v9/projects/stem-shovel`).
  The Vercel adapter then adds a route that sets `__vdpl=<deployment id>`
  (`Path=/; HttpOnly`) on every document response, and Vercel sends a
  request that carries the cookie to that deployment.
- **A document request can be pinned too.** After v0.298.0 went out,
  Kevin's Chrome kept getting v0.297.0, two releases back: the request
  log (`vercel logs requests --deployment <old id> --since 3h --json`)
  showed his reloads of `/admin/*` and `/dashboard` answered by the old
  deployment, and only `/_app/version.json` (the adapter clears the
  cookie for that one path) reaching the new one. The old deployment's
  response sets the cookie to itself again, so the browser stays there:
  the "new version" notice appears, and its Reload lands on the old
  build. It ends when the cookie is deleted or the old deployment is
  more than twelve hours old.
- **It does not reproduce everywhere.** From the VM, curl with the old
  cookie and `Sec-Fetch-Mode: navigate` got the new deployment on every
  production page, and the old one without that header; on staging the
  same request stayed pinned on `/` and was released on every other
  page. SvelteKit's documentation says a reload gets the newest
  deployment; Vercel's says the cookie pins every request. Do not rely
  on either.
- **To check a "production is not updated" report:** the footer's version
  from curl proves the deployment, not what a pinned browser gets. Look
  at the old deployment's request log for the browser's user agent.
- **To release one browser:** delete the `__vdpl` cookie (DevTools,
  Application, Cookies) and reload.
- **Switched off the same day** on Kevin's word:
  `vercel api /v9/projects/stem-shovel -X PATCH -F skewProtectionMaxAge=0`.
  It took effect at once, with no deploy: a request carrying an old
  deployment's cookie got the current release within twenty seconds, on
  production and staging. A build made after that sets no cookie. Leave
  it off unless the pinning is understood: the app's own handling of a
  new version (docs/environment.md, "Deploys and open tabs") does not
  need it.

## SvelteKit 3: `replaceState` is deprecated, answers with a promise, and its replacement runs the navigation hooks (2026-12-08)

- **`replaceState(url, state)` from `$app/navigation` is async in
  SvelteKit 3.4** (`Promise<void>`; the linter's no-floating-promises
  rule is what said so) and marked deprecated for
  `goto(url, { state, shallow: true, replace: true })`, with one console
  warning in dev. The two are not the same: read in
  `@sveltejs/kit/src/runtime/client/client.js` (`update_state`), the
  `goto` form runs `beforeNavigate`, `onNavigate` and the rest of a
  navigation's finish, and `replaceState` runs none of them ("for
  backwards compatibility"). The root layout counts a page view in
  `afterNavigate`, so an address written on every change of a list's
  search would count one each time. `utils/pageQuery.ts` (the admin
  lists' view in the address) and the Sessions page stay on
  `replaceState`; when it is removed, move them to the `goto` form and
  have the page-view hook skip a shallow navigation. Neither form moves
  focus (`reset` is false), so a search box keeps the caret while the
  address is written.

## A function returned from `beforeEach` runs as the test's cleanup (2026-12-08)

- **`beforeEach(() => mock.mockReset())` calls the mock after every test.**
  Vitest treats a function returned from `beforeEach` as that test's
  teardown, and `mockReset()` returns the mock itself, so the arrow
  without braces hands Vitest the mock to call. It goes unnoticed until
  the mock is given an implementation that throws: the test then fails
  with that error, reported at the line of the `throw` in the test file,
  though every call the code under test made was caught. Found writing
  the test for `utils/pageQuery.ts` (a `replaceState` that refuses): the
  assertion `not.toThrow()` passed and the test still failed. Write the
  hook with braces: `beforeEach(() => { mock.mockReset(); })`.

## A Playwright state check waits for an element that is not there (2026-12-08)

`locator.isEnabled()` (and `isDisabled`, `isChecked`, `getAttribute`,
`evaluate`) wait for the element up to the default timeout before they
throw; only `count()` and `isVisible()` answer at once. A probe that read
`play.isEnabled().catch(() => null)` on every sample took thirty seconds
a sample once the song was playing, because the Play button had become
Pause: the playhead seemed to cross the song in three seconds, and it
read as a playback bug on staging and production until the worklet's own
messages showed real time. In a polling probe, ask `count()` first, or
pass `{ timeout: 0 }`. From `.screenshots/space-selection-stage.mjs`
while reproducing v0.297.1's bug.

## Three library behaviors behind three Sentry issues (2026-12-07)

Each was a one-off in production, and each is how the library is meant to
work, so it will come back wherever the same call is written again.

**Drizzle refuses an update with no values, in `.set()` itself.**
`db.update(t).set({})` throws `No values to set` synchronously
(`mapUpdateSet`), before any query, and values that are `undefined` do
not count. An update built by spreading only the fields a row lacks
(`finishStemMetadata`) is empty whenever the row lacks nothing, which a
second pass over the same row makes happen (STEM-SHOVEL-82). Build the
object first and return when it is empty. The tests' `fakeDb` now throws
the same error at the same moment, so a test meets it before production
does; a fixture row missing a not-null column the code copies (a song
without a title) trips it too, and the fix there is the fixture.

**SvelteKit 3's `goto` rejects an address the app has no page for.** A
route served only by a `+server.ts` (a file's `/f/<code>`, a redirect) is
not in the client's route table, so `goto("/f/abc")` rejects with
`navigation_route_missing` and nothing happens (SvelteKit 2 fell back to
a page load). The message in development says what to do: use
`window.location`. A link read from data (a notification's `href`) can be
either kind, so go there through `followLink` (`src/lib/utils/`), which
loads the address when `goto` rejects (STEM-SHOVEL-89, reproduced on dev
with a probe row).

**Svelte's `bind:paused` throws `play()`'s rejection again.** Writing
`false` to the bound value makes the binding call `media.play()` and, in
its own `.catch`, set the value back and rethrow
(`svelte/src/internal/client/dom/elements/bindings/media.js`). That
rejection belongs to nobody: a file the browser cannot play
(`NotSupportedError`) or a play interrupted by the next one
(`AbortError`) becomes an unhandled rejection in Sentry, and the button
flips back with no word to the user (STEM-SHOVEL-7V, 7W). An explicit
`audio.play().catch(…)` beside it does not help, since the binding's own
call still runs. Where a refusal is possible (a demo before its MP3
copy), start the element yourself and never write `false` to the bound
value: the binding still follows the element's play and pause events,
and writing `true` (pause) is safe. `DemoPanel` and the demo's page do
this; the other seven `bind:paused` players (sessions, the project
player, mixes) play files the app rendered and were left as they are. In
jsdom the element never plays and `paused` is always true, so a test
needs a stand-in whose `play()` clears `paused` and fires `play`
(`playableMedia` in `DemoPanel.svelte.test.ts`).

## A popover lost its background while the browser's position fallback was in effect (2026-12-06)

The menus and info tips were placed by CSS anchor positioning with
`position-try-fallbacks: flip-block`, so the browser opened one above
its button where there was no room below. On Kevin's Mac, in Chrome 158
and in Safari, a menu in that flipped placement was drawn with no
background at all: its text and its dividers in the right place, the
rows behind showing through. Read in his console, the open popover's box
was right (258 × 412, `position-area: span-right top`), the `bg-oxford`
class was on it, and its computed `background-color` was `rgba(0, 0, 0,
0)`. Removing `position-try-fallbacks` from the element in DevTools
brought the background back at once (and the menu returned below). The
same stem's menu was fine whenever it had room to open below.

Not reproduced here: Chromium 159 and Chrome 150 on Linux computed the
color in every flipped menu, on dev and on staging's build (some 300
openings, wide and narrow layouts, 5 and 32 stems, every row muted). Why
those two browsers drop it was not found. `bg-oxford` is
`color-mix(in oklab, var(--colors-oxford-DEFAULT) var(--un-bg-opacity),
transparent)`, and a declaration that computes to plain transparent
with its class still matching is one whose `var()` did not resolve; the
padding on the same element, from the inherited `--spacing`, did
resolve, which points at the registered, non-inherited
`--un-bg-opacity` in the fallback's style pass. That is a guess, not
something measured.

What is certain is that a popover in its plain placement paints, so the
side is now chosen in script as the popover opens (`utils/popoverSides`,
`watchPopoverSides` in `anchorFallback.ts`) and applied as an ordinary
`position-area` class: `ContextMenu` (the row and toolbar menus, and the
menus at the pointer) and `InfoTip`. Nothing in `src/` uses
`position-try-fallbacks` any more; do not bring it back for a popover
with a background from a UnoCSS color utility without seeing it on a
Mac. Still open: where a menu fits on neither side (a short window) it
runs off the foot of the window, as it did under the browser's
fallback.

## Sticky does nothing inside a box that could scroll but never does (2026-12-06)

`position: sticky` sticks to the nearest ancestor that is a scroll
container, and `overflow: auto` or `hidden` makes one whether or not it
ever scrolls. The song page's transport sat inside a docked panel whose
body is `overflow: auto` (for when the panel floats at a fixed height)
and whose root is `overflow: hidden` (for its rounded corners): as tall
as its content, neither moves, so the sticky transport scrolled away
with the page. `overflow: clip` clips the same corners without making a
scroll container, and sticky then reaches the window. The actions row
at the foot of the page has always worked because it is the panel's
sibling, not inside it. From giving the stem player a floating transport
(`scrollsWithPage` on `FloatingPanel`).

## A row dragged down a keyed list loses its pointer capture (2026-12-06)

The drag-to-reorder lists pressed a grip, called `setPointerCapture` on
it and listened for `pointermove` and `pointerup` on the grip alone. As
rows trade places a keyed `{#each}` moves elements in the page, and
which ones it moves is its own business: dragged up, the neighbors
moved and the grip kept its capture; dragged down, the dragged row
itself was taken out and put back, and a browser releases capture from
an element that leaves the document (`lostpointercapture` fires). The
moves and the lift then went to whatever was under the pointer: the row
stopped following, stayed dimmed for good, and the order was never
saved, so a reload put it back. The build before the December
framework bumps did the same (checked on its preview deployment), so it
did not come with them; when it began was not found. The drag now
follows the pointer from the window (`utils/followPointer.ts`). The
stall was seen in the stem player; the four other lists dragged the
same way (the project page's songs, a set list's rows, a show's sets, a
session's recordings) got the same change, though the project page did
not stall when tried: which rows a list moves decides it. Two smaller
things surfaced with it:
`dropIndexAt` counted the dragged row's own middle, so a row dragged
down jumped a place ahead of the pointer after a few pixels (which is
what made the stall so easy to reach); and Node's `EventTarget` does not
remove a capturing listener when `removeEventListener` is given a bare
`true`, only `{ capture: true }`, where a browser takes either. Found
when Kevin reported a stem reorder that stalled and snapped back;
`tests/e2e/player.spec.ts` drags a row down and back.

## Svelte 5.58.1 to 5.60.2: a keyed each can throw as its branch is replaced (2026-12-06)

`TypeError: Cannot read properties of undefined (reading 'e')` in
`reconcile` (svelte's `each.js`), from the each block's `commit`, with no
frame of the app's in the stack. Since 5.58.1 the commit reads the list
again as the committing batch sees it; when the same flush has already
replaced the branch the block lives in, that list can hold a key the
block never built an item for. Upstream:
[sveltejs/svelte#19371](https://github.com/sveltejs/svelte/issues/19371),
open, with a fix in review (#19372, not in 5.60.2); 5.58.0 and 5.57.3 do
not have it. Production saw it once, the day v0.292.2 took Svelte from
5.57.3 to 5.59.2: two events a second apart in one session, on arriving
at the front page from a sign-in that followed a sign-out
(STEM-SHOVEL-8S). Not reproduced: `.screenshots/signin-home.mjs` walks
the same trail through the real controls, four times on dev and six on
staging's build, without an error. Before the next Svelte bump, read
that issue: take a release that carries the fix. If the error returns
for more people first, the way back is `svelte` pinned to 5.58.0, as a
release of its own.

## A ringing bass string reads an octave high once its second harmonic takes over (2026-12-05)

A plucked bass string's fundamental dies faster than its octave. In the
detector's normalized autocorrelation the peak at half the period then
climbs toward the true one: on FreePats' recorded bass it reached 92 to
98 % of it between 1.3 and 3 s into the note. McLeod's method takes the
first peak within a tolerance of the tallest, and at the usual 0.93 the
half-period peak won: a recorded open A read as A2 from 2.4 s on, at
two thirds of its starting level, and the tuner lit the G string (the
needle did not move: an octave is the same cents). A sine, or a tone
with fixed harmonics, never shows this, which is why the synthetic
tests passed for months. Measured over the app's sampled instruments,
0.98 takes the bass's wrong readings from 146 in 2,082 to 2 and costs
the classical guitar 3 in 5,416, an octave low inside one pluck; 0.99
starts to cost more than it saves (`PEAK_TOLERANCE` in
`src/lib/audio/pitch.ts`). Found when Kevin asked for a test of a
five-string's low B on the chord player's bass samples: the low B read
correctly; the open A did not (`input.bass.test.ts`).

No tolerance holds the octave once the fundamental is gone, and one
recording in the app shows it: the classical guitar's G♯3
(`static/kits/guitar/Gs3.mp3`). It is named correctly (it reads 209 Hz
for its first 0.7 s, and FreePats' own instrument file maps it to that
key), but its fundamental falls 24 dB below its octave within a second
and 34 dB by two, where the G3 and A3 beside it stay within 0 and 9 dB.
From 0.8 s the note reads 417 Hz, G♯4, and rightly: what is left is a
G♯4. Likely that guitar's body resonance, which sits near 200 Hz on a
classical guitar and drains a note there fast (not checked beyond the
measurement). The other 78 sampled notes (47 guitar, 19 electric
guitar, 12 bass) read as named, within 16 cents. Only a tuner that
remembers the octave it first heard would keep such a note's name while
it rings; ours does not (looked into 2026-12-06, when Kevin asked).

## jsdom 31 writes a transform back in its short form (2026-12-05)

`element.style.transform = "translate(80px, 0px)"` reads back as
`translate(80px)` under jsdom 31 (its newer CSS library serializes a
value the way a browser's computed style does); jsdom 30 kept the text
as written. A test that compares a style's text exactly breaks on the
bump while the component is unchanged: match either form, or compare
what the text means. Found raising jsdom 30.1 to 31.0.1
(`StudioTimeline.svelte.test.ts`, the one failure in 6,552 tests).

## A browser test that fails part way leaves what trips its next run (2026-12-05)

The DAWproject test saves an attachment to a song on dev and removes it
as its last step. Three runs that failed before that step left three
attachments of the same name, and from then on the test's own locator
named three tiles (Playwright's strict mode) and it failed on every
run, for a reason that had nothing to do with the app. A test that
writes to a shared stage clears its leftovers at its start as well as
its end (`removeSavedFiles` in `tests/e2e/studio-dawproject.spec.ts`).
Found on the first nightly-mode run of the browser tests.

## pdfkit 0.21 loads as an ES module, with dependencies that are ES modules only (2026-12-05)

pdfkit 0.21.0 moved to fontkit 3, linebreak 2, png-js 3 and
`@noble/*` 2, all `"type": "module"`, and gained a Node entry of its
own (`js/pdfkit.node.mjs`, chosen by the `node` + `import` export
condition). The built functions trace that file, so the chain is ESM
from our import down, which is the direction the server-dependency
rule wants; its CommonJS entry (`js/pdfkit.js`) would `require()` those
ES modules, the thing Vercel's launcher has refused at cold start, so
nothing here may `require("pdfkit")`. Checked in
`.vercel/output/functions/*/node_modules/pdfkit/js` after the build.

## A Foldkit Command cannot be compared with `toEqual`, and a Story cannot leave one pending (2026-12-04)

Two things met when the tuner's start began returning a timer
(`WaitBeforeSlowStartHint`, the tuner's second pass). A Command instance
carries an Effect of its own, so `expect(result.commands).toEqual([
WaitBeforeSlowStartHint({ attempt: 1 })])` fails on two Commands that
are the same; compare `name` and `args` (`named` and `timerFor` in
`src/lib/machines/tuner/machine.story.test.ts`), or use the Story's own
`Command.expectExact`. And `story(...)` refuses to send a Message while
a Command is pending, so every story that starts the tuner and then lets
the input answer failed with "unresolved Commands". The timer's report
carries the number of its attempt and `update` ignores any other, so a
story resolves the timer with an attempt no start has (`timerSetAside`):
that takes it off the pending list and changes nothing, and the real
report is sent by hand where the test wants it. OK Tuner met both first
(its FINDINGS, "A test cannot leave a timer pending").

## The tuning picker already says which tuning is chosen: an ARIA combobox carries its value (2026-12-04)

OK Tuner's tuning picker was named "Tuning" by an `aria-label` that hid
the words on it, and its fix put the chosen tuning into the name. This
app's picker (`ComboBox.svelte`) is a `role="combobox"` button, and
Chrome exposes its text as the combobox's value: the accessibility tree
reads `combobox "Tuning"`, value "Guitar - Standard" (`Accessibility.
getFullAXTree` in headless Chrome, 2026-12-04). Adding the tuning to the
name would have it said twice. What was wrong instead: the tuner's own
`aria-label="Tuner"` sat on a `<div>` with no role, which Chrome does not
expose at all (it is now `role="group"`), and the icon-only settings
button was "More actions". Read a control's name and value from Chrome
before porting a naming fix from another component.

## Measuring the pitch detector in one Bun process misleads after the first sample rate (2026-12-04)

Timing `detectPitch` at 48 kHz and then at 44.1 kHz in the same Bun
process gave 4 ms a call for the first and 56 to 73 ms for the second;
run alone in a fresh process, 44.1 kHz took 4.8 ms (floor 40 Hz) and
7.3 ms (floor 28 Hz). The JIT had specialized the loop on the first
run. Time each case in its own process and interleave the variants
being compared (`.screenshots/pitchtime.ts` on the dev VM, the tuner's
second pass). In headless Chrome the difference the floor makes was
inside the run-to-run spread of the page's script time.

## Playwright's `page.route` switches the HTTP cache off, so a file asked for twice is counted twice (2026-12-04)

A probe that sets any route (`page.route`, `context.route`) runs with
the browser's HTTP cache disabled: Playwright sends
`Network.setCacheDisabled` while request interception is on. Every probe
here that adds the firewall's `x-smoketest-token` did it with
`page.route`. For a cold visit that is harmless, except where a page
asks for the same URL more than once: the home page's song player and
its Dawn demo both fetch the featured song's stems, and with the cache
off those are two downloads each, where Chrome with its cache on shares
the one download between the two requests. The before-and-after of the
machines pilot reported "29 MB, each file fetched twice" from it, and a
release note said so, until a run with the cache on showed ten requests
and 14.2 MB on the wire. `scripts/perf-routes.mjs` now adds the header
through CDP's own `Fetch.enable` with a pattern for the stage's origin
(`steer`), which does not touch the cache; the one-off probe that
settled it is `.screenshots/home-audio-cache.mjs` on the dev VM, which
also reads `Network.requestServedFromCache` and `fromDiskCache`. Before
saying a page downloads something twice, count bytes with the cache on.

## Fallow skips what git ignores, `.git/info/exclude` included: an unanchored pattern hid a route (2026-12-03)

`bunx fallow audit` reported `listTriageReports` in
`src/lib/server/data.ts` as an unused export introduced by a branch that
never touched it. Its one consumer is
`src/routes/api/triage/reports/+server.ts`, and a line `reports/` in
this checkout's `.git/info/exclude` (added to keep an untracked
`reports/` folder at the root out of `git status`) matched that
directory too. Git goes on tracking a tracked file whatever the ignore
rules say, so nothing looked wrong; Fallow leaves ignored paths out of
its graph, tracked or not, so the route vanished and its imports with
it. The plain `fallow dead-code` listed the export as well, among the
inherited ones; the audit called it new only because a change to
`package.json` widened what it compared. Local to one checkout, so CI
never saw it. Anchor a private ignore to the root (`/reports/`), and
when Fallow calls something unused that is plainly used, ask
`bunx fallow list --files` whether it sees the consumer at all, and
`bunx fallow dead-code --trace <file>:<export>` what it found.

## Under `FOLDKIT_DEV=1`, a preserved Model goes to the next page that starts the machine, whoever opens it (2026-12-03)

With Foldkit's Vite plugin on (`FOLDKIT_DEV=1 bun run dev`), an edit of
a machine's file reloads the whole page and the machine comes back in
the state it was in: the tuner, on before the edit, is on again after
it, with no press. That is the plugin's purpose and it works here. But
the plugin holds the preserved Model on the dev server and hands it to
the next runtime of that machine to ask, once: if the page that was
edited under is gone, a brand new browser opening `/tuner` gets it, and
its tuner starts listening (the microphone opens) with nobody having
pressed On. The page after that starts off as usual. A press sent while
the machine is still loading is then applied on top of the restored
state, so "press On" can turn a restored tuner off. Development only,
and only with the switch on: a build has no `import.meta.hot`. In a
browser check of a machine under `FOLDKIT_DEV=1`, read what the tool
shows before pressing anything. Found landing the machines pilot (three
probe runs against a throwaway server on another port).

## A Foldkit program in a container with no id runs nothing and says nothing (2026-12-02)

`Runtime.makeElement` and `embed` given an element whose `id` is empty
boot no program, throw nothing and log nothing, in a production build as
in development: the tool simply never answers. The spike lost time to it
(branch `spike/foldkit-tuner-embed`). Both halves of the bridge now
throw on an empty id (`defineMachine.ts`, `createMachine.svelte.ts`,
each with a test), and a component passes `$props.id()`, which is also
unique when a tool is on a page twice.

## Without its Vite plugin, a Foldkit runtime waits 500 ms in development and warns (2026-12-02)

In development (`import.meta.hot` set) every Foldkit start first asks
`@foldkit/vite-plugin` over Vite's socket for a preserved Model, and with
no answer waits 500 ms (`Effect.timeout`) and logs "No response from
@foldkit/vite-plugin…" before booting (`modelPreservationBridge.js` in
foldkit 0.170.0). There is no option to switch it off. Events sent
meanwhile are kept, so nothing is lost, but the first press on the dev
server is half a second late and the console warns on every start. A
build is unaffected (no `import.meta.hot`). `vite.config.ts` answers the
request itself with Foldkit's own "nothing preserved" reply (`{ id }`)
when the plugin is off (`foldkit:no-preserved-model`). Found by the
machines pilot's browser pass.

## Foldkit's "Slow update" warnings are development-only (2026-12-02)

Foldkit times `update`, the view and the patch, and warns past a budget
(4 ms for `update`) only when `import.meta.hot` is set. On the dev server
the tuner machine's updates sometimes took 5 to 7 ms in headless Chrome;
none of it reaches a build. They are noise in a browser check of the dev
server, not a failure; `slow: false` or `slow.thresholdOverrides` would
change them, and are not used. From the machines pilot.

## SvelteKit has no `transformIndexHtml`, so Foldkit's devtools overlay cannot be injected (2026-12-02)

`@foldkit/vite-plugin` adds the devtools overlay through Vite's
`transformIndexHtml`, which SvelteKit does not call (`vp check` prints
`transform_index_html_unsupported` for UnoCSS's plugins too). The scoped
wrapper in `vite.config.ts` drops `foldkit:devtools-overlay`, and
`@foldkit/devtools` is not installed. From the machines pilot.

## Foldkit releases nothing on a crash, and `dispose` or a crash sends nothing on a Port (2026-12-02)

A managed resource is released when its requirements go away or the
runtime is disposed of, but a crash in `update` or a subscription stops
the runtime without running the release: the tuner's microphone stayed
open (the spike, then `machine.test.ts`). Neither a crash nor `dispose`
sends a last value on an outbound Port either, so a host that draws from
the Port keeps drawing the last state. The bridge handles both:
`withLive` returns an `onCrash` that closes whatever is open
(`makeInputs().closeAll`), and `createMachine` resets the snapshot to
`initial` on unmount and on a crash.

## A managed resource's `acquire` cannot require a service, and cannot be interrupted (2026-12-02)

Foldkit 0.170.0 types a managed resource's `acquire` with no
requirements, so a live object from the host (the Practice Amp's input
node) cannot reach it as a Layer service: build the resources around the
object in a closure, once per start (`withLive` in `defineMachine.ts`,
`makeInputs` in `tuner/input.ts`). `acquire` runs under
`Effect.acquireRelease`, so it is uninterruptible: a stop while the
permission prompt is open cannot cancel `getUserMedia`, and the runtime
releases the microphone once it opens. The spike found the first, the
pilot's runtime test the second.

## A Foldkit Port sends the latest value of a task, not every step (2026-12-02)

Messages are processed on a microtask scheduler and the snapshot
subscription publishes through a PubSub, so a burst of events sent in
one task comes out on the outbound Port as one snapshot, the last. A
host that needs every transition (the tuner's `onrunning`) hears the
changes that were seen, not each step. `defineMachine.test.ts` holds
both: one snapshot per visible change when events are spaced, the
latest for a burst. From the machines pilot.

## `Runtime.hydrate` cannot adopt HTML that Svelte rendered (2026-12-02)

Foldkit hydrates only markup it rendered itself, so a Foldkit view
cannot take over a server-rendered Svelte component's DOM: it would
redraw it, with a flash and a second styling path. One reason the
machines have no view and Svelte keeps drawing (the spike, round 1;
`docs/foldkit-machines-design-2026-12-02.md`, approach B).

## A static import of a machine puts Effect in the page's server chunk; a dynamic one still ships it in the server output (2026-12-02)

A component that imports a machine statically pulls Effect and Foldkit
into that page's server bundle and runs them at render (the spike). The
bridge's `load` is a dynamic `import()`, so the server draws `initial`
and never loads the machine; `staticMachineImports.test.ts` keeps it so.
The dynamic import is still bundled for the server: the build's server
output gains `chunks/machine.js` (181 kB) beside `chunks/TunerMachine.js`,
loaded by nothing at runtime. Measured by file names and sizes only.

## Foldkit's renderer stays in the bundle of a machine with no view (2026-12-02)

`Runtime.makeElement` brings Foldkit's virtual DOM and renderer whether
or not the program draws anything (a machine's view is `h.empty`): about
half of Foldkit's share of the machine's chunk in 0.170.0, and nothing in
Foldkit lets a program leave it out. Worth raising with Foldkit. From the
spike's bundle stats.

## Effect shared by a machine and the song page moves into its own chunk (2026-12-02)

Before the machines, the song page's Effect was inlined into its node
(`nodes/19`). With a second dynamic consumer, the build splits Effect
into one shared chunk that both import, holding the union of what the
two use: the song page's node and its Effect went from 106.1 to 114.2 kB
gzip (331.4 to 356.6 kB raw; Effect 4.1.0 alone accounts for 0.4 kB of
it). The machine then costs that chunk nothing on a visit that has
already loaded the song page. On the server, `chunks/Effect.js` grew
from 314.7 to 383.6 kB, most likely the same merge (read by file size
only, never contents). Measured on production builds by the machines
pilot.

## `fallow audit` blames an inherited unused export on a change to `package.json` (2026-12-02)

With `package.json` and `bun.lock` changed, the audit counted
`listTriageReports` (src/lib/server/data.ts, unused on `dev` too, as a
full `fallow dead-code` shows) as introduced by the change, and failed.
The dependency commit alone reproduces it. Check a surprising
"introduced" dead-code finding against `fallow dead-code --format json`
on the base before acting on it. From the machines pilot's dependency
commit (Effect 4.1.0, Foldkit 0.170.0).

## Bun 1.4.2 drops the `libc` fields from `bun.lock` (2026-12-02)

`bun install` with the pinned bun 1.4.2, adding Foldkit, rewrote the
platform-binding entries of `bun.lock` without their `libc` fields. The
install and CI's frozen install are unaffected; it is diff noise to
expect after any install with 1.4.2. From the machines pilot.

## In a component test, call `cleanup()` before restoring stubbed globals, and stub `scrollIntoView` (2026-12-02)

testing-library's automatic cleanup runs after the test file's own
`afterEach`, so a component whose teardown calls a stubbed global
(`cancelIdleCallback`) failed with "not defined" once `vi.unstubAllGlobals()`
had run. Call `cleanup()` first in `afterEach`. jsdom also has no
`Element.scrollIntoView`, which the ComboBox calls when its list opens:
stub it on the prototype. From `createMachine.svelte.test.ts` and
`TunerMachine.svelte.test.ts`.

## `structuredClone` throws on a list that holds `$state` proxies (2026-12-02)

A component that edits a list from reactive state by `map`, `filter` or
spread hands back a new array whose untouched items are still the
state's proxies, and `structuredClone` refuses a Proxy
(`DataCloneError`: "#<Object> could not be cloned" in Chrome, "Proxy
object could not be cloned" in Firefox). Dawn's `setInserts` cloned the
insert panel's list that way, so a strip took its first insert (a plain
object in an empty list) and threw on every change after it. Take
`$state.snapshot(x)` before `structuredClone`, as the rest of
`studio.svelte.ts` does. Sentry showed it for Firefox only because one
person used it there; it failed everywhere. From STEM-SHOVEL-5Y and 83.

## A fallback that costs more than the thing it replaces is not a fallback (2026-12-02)

The stem player streams a song that is too large to hold decoded, and
fell back to holding it decoded when streaming failed. For exactly the
songs that needed streaming, the fallback was the crash streaming
exists to avoid, and on a phone the tab died before the report was
sent, so Sentry showed the after-effect ("did not finish last time")
and almost never the cause. Check the fallback against the same limit
that chose the first path. The cause came out by reading every event of
the issue, not its latest: two of ten carried the streamed failure and
its 404. From STEM-SHOVEL-7J.

## A job's temp dir is cleaned at the end, which is too late for a job that decodes per stem (2026-12-02)

`tempDir` (effect/resources.ts) removes a job's directory when its scope
closes, so nothing leaks between runs. Within a run that is no bound:
the notes job decoded 30 s of every stem to a 4 MB file and kept them
all, and a song of 57 stems wrote 220 MB beside its 57 renditions and
hit the function's 500 MB `/tmp` (`ENOSPC`, reported by ffmpeg as "Error
closing file" on whichever write came next, and by another job on the
same instance as a failed Blob read). Sentry showed six events; the
runtime logs showed it failing on every run for that song, about a
minute in. Delete a decoded file as soon as it is read
(`Effect.ensuring`), and size what a job holds by the largest song, not
the usual one. The events' breadcrumbs gave the stem count (one Blob
read a stem), which is what made the cause plain. From Sentry
STEM-SHOVEL-8E and 6Z.

## UnoCSS's `touch-pan-y` computes to `auto` here; write the property out (2026-12-01)

presetWind4 emits `touch-pan-y` as `touch-action: var(--un-pan-x)
var(--un-pan-y) var(--un-pinch-zoom)` and sets only `--un-pan-y`. The
other two are never defined in this build, so the declaration is invalid
and the element keeps `touch-action: auto`: in an emulated phone the
browser took a sideways drag back (`pointercancel`) after two moves.
`getComputedStyle(el).touchAction` shows it. `[touch-action:pan-y]`
works (the stem player's waveforms, and the drum machine's step grid,
where a finger's drag across a row had painted only its first step since
the grid was built). `touch-none` is a single value and is fine. From
the stem player's phone pass.

## A Playwright element screenshot of a tall element drops the touch media query (2026-12-01)

`locator.screenshot()` on an element taller than the emulated phone's
viewport drew the page as a mouse would see it: styles under
`@media (pointer: coarse)` were off in the picture while
`boundingBox()` and `matchMedia` on the same page, before and after,
said they were on. `page.screenshot({ clip })` draws them. Check a
touch-only style with the page's screenshot, not the element's.

## An in-page `import()` that fails skips SvelteKit's `handleError` (2026-12-01)

SvelteKit's client `handleError` hook sees a chunk that fails to load
during a navigation or a preload, and `hooks.client.ts` already let one
pass when `updated.check()` said a new release was out. A dynamic
`import()` made by the page's own code (a module loaded lazily when a
control is used) is not SvelteKit's: when its chunk is gone after a
deploy, the rejection is unhandled and goes straight to Sentry's global
`onunhandledrejection` handler, never through `handleError`. So it was
reported as an error, and the control silently did nothing. Catch it in
Sentry's `beforeSend` instead (it may return a promise), reading the
error from `hint.originalException`; there the app can also tell the
member (the new-version notice). `updated.check()` answers `false` in
dev without fetching. Do not drive app behavior from `beforeSend`,
though: Sentry's dedupe integration drops an event that repeats the one
before it before `beforeSend` is called, so a second identical failure
(a second press of the same control) never reached the code that told
the notice. Seen on staging with a real build; the notice is now told
from the hook's own `unhandledrejection` listener and `beforeSend` only
keeps the event out of Sentry. From STEM-SHOVEL-1C, Mobile Safari's "Importing a
module script failed." on `/multitrack-recorder`.

## A popover opened from inside another is its child, and closes with it (2026-12-01)

A `popover="auto"` shown by a `popovertarget` button that sits inside
an open popover joins the browser's stack as that popover's child:
hiding the parent hides it too. `ContextMenu` hides itself when focus
leaves it (`onfocusout`), so a panel opened from one of its items
closed the moment its own text area took the focus, with what was being
typed. Component tests did not see it (the fake popover has no stack);
a browser did. Open such a panel by script after hiding the menu
(`showPopover()` with no invoker inside the menu), and make a panel
people write in `popover="manual"` so a click elsewhere cannot dismiss
it. From the stem notes' panel (`StemMenu.openNotes`).

## `overflow-x: hidden` on the page shell stops anything sticking to the page (2026-11-30)

`overflow-x: hidden` computes `overflow-y` to `auto`, so the element
becomes a scroll container. The app's shell (`src/app.html`, the grid
inside `body`) had it and is as tall as its content, so it never
scrolls: the document does. `position: sticky` sticks to the nearest
scroll container, and inside one that never scrolls it never sticks,
with no error to say so. The drum tutorial's `sticky bottom-2` bar had
been inert since it was written. `overflow-x: clip` clips the same
overflow without making a scroll container; the shell uses it now
(`overflow-x-clip`, safelisted, since UnoCSS does not scan `app.html`).
`body` keeps `overflow-x-hidden`: its overflow goes to the viewport,
which is the scroller. Found making the song page's Uploads and
Downloads row stick to the foot of the window.

## A UnoCSS icon in a block row has no width (2026-11-30)

`presetIcons` here sets an icon's size, mask and color but not its
`display`, so `<span class="i-ph-trash mr-2">` is an inline box, and
`width: 1em` does nothing on an inline box: the icon is not drawn and
only its margin shows. Inside a flex or grid parent the span is
blockified and appears, which is why most icons in the app work and why
this went unseen: the stem row's menu, the Uploads and Downloads menus
and a few others put icons in `block w-full … text-left` rows, where
they were invisible and the labels looked indented beside the rows
without an icon. Put an icon in a flex row (`flex items-center`), or
give it `inline-block`. A probe that lists every `[class*="i-ph-"]`
whose computed display is `inline` finds them
(`.screenshots/inline-icons.mjs`, not committed). Separately, a
`ContextMenu` with `position="bottom left"` opens leftward: on a trigger
near the left edge the browser shrinks the popover to the space there
and clips its content.

## One SARIF result without a location fails the whole code-scanning upload (2026-11-30)

GitHub's code scanning answers "locationFromSarifResult: expected at
least one location" and marks the upload failed when any result in the
file has no `locations`, and `upload-sarif` then fails the job. Fallow
3.43.1 writes its clone groups (`fallow/code-duplication`) with a rule
and a message and nothing else, so the Fallow workflow failed on any
pull request whose changed files held a clone group, whatever the pull
request changed (PR #24, whose own checks passed). The verdict step was
advisory; the upload was not. `scripts/fold-sarif.ts` now folds the
runs and leaves located-less results out, saying how many in the job's
log (`foldSarifRuns`). The duplicates still show in `bunx fallow` and in
a local `fallow audit`.

## A missing column reads as its own name, not as an error (2026-11-30)

SQLite takes a double-quoted name that matches no column as a string
literal, and Drizzle quotes every column. So a deployment whose
database lacks a new column does not fail with "no such column": the
select returns the text `key_chords` for it, and on a JSON column
Drizzle's parse throws `SyntaxError: Unexpected token 'k', "key_chords"
is not valid JSON`. That Sentry title, with the column's name in it,
means a migration has not reached that stage's database. Seen when
v0.275.0 reached production before migration 0126 did (the home,
project and song pages answered 500 for about ten minutes): the
migration's file was only on `dev` and `staging`, so a checkout of
`main` had nothing to apply. Before a push to `main` with a migration,
the pasted `db:status` from production must name the new migration, and
`smoke:urls` runs against production as soon as the deployment is
ready.

## `eq` on a Drizzle JSON column compares the stored text (2026-11-30)

`eq(song.changes, value)` on a `text(…, { mode: "json" })` column binds
`JSON.stringify(value)`, so SQLite compares strings: equal only when the
keys are in the same order and there is no stray whitespace. That makes
it usable as a cheap "the row is still what I read" guard on an update
(`replaceSongKey` writes the chords' key only onto the changes it was
decided against), as long as every writer builds the objects the same
way (`updateSongChanges` always writes `kind`, `start`, `value`); a row
written by hand in another shape simply never matches, which fails
safe. The tests' fake database compared with `===` and so never matched
two equal arrays: it now compares JSON values by their text.

## A part that sits on the fifth reads as the fifth's key (2026-11-30)

Profile matching (Krumhansl-Kessler here, and any table like it) scores
a key by how much each pitch class sounds, so a voice that holds the
fifth over the key's own chords makes the fifth the loudest class and
its key the best match: a song in E on E, B, A, G♯m and F♯m with a
vocal resting on B reads as B major. The singer's partials help (a sung
B carries F♯ and D♯, B major's triad), but the note alone is enough,
and the chords lean the same way: B is in three of the five. Not
out-of-tune singing and not hum: the reporter's files measured in tune
and clean. No weighting of
the stems fixes it either (weighing a stem by how many classes it
spreads over favors the drums, the most level of all), and a stronger
cost on key changes that removes that song's false changes also removes
Mop Heart's real one. Chords decide what pitch-class counts cannot: A
major is not in B major. From the reporter's two stems, run through the
old and new detector (`.screenshots/` scripts, not committed).

## A component's props follow the page after it is gone (2026-11-30)

In an async function of a component (or of a class the page built with
`song: () => data.song`), a prop read after an `await` is the page's
data as it is then, not as it was when the function began, and that
holds after the component is destroyed. The song page's component is
kept from one song to the next, and SvelteKit hands a page its data
through props that stay live: `StemUploader.run` read `songId` for each
file's reservation, so with the next song opened mid-batch the later
files were reserved on that song, and the batch's detection was saved to
it; on the project's page `data.song` is undefined and the same read
threw. Take what an action is about (the song's id, the callbacks) into
constants before the first `await`, and compare against the live prop
only to ask "does the page still show it?" (`SongCheck`'s `#shows`, the
uploader's `stillShown`, which catches the throw). Found on a user's
report of new songs taking a wrong key; reproduced in a browser on dev
before the unit tests were written.

## Linear FFT bins give the top of a chroma band the most say (2026-11-30)

Folding FFT bins into pitch classes by nearest semitone, unweighted,
counts a semitone by its width in hertz: the band's top octave holds as
many bins as everything under it, and if the band does not end on the
octave of where it began, the classes with one semitone more win. With
110 Hz to 4.2 kHz that was B (117 bins to D's 66), so anything unpitched
read as a key around B, and since each frame was normalized before
summing, a rest's noise floor or mains hum counted as a bar of music (60
Hz hum and its harmonics are B and F♯ outright; 50 Hz would be G).
Weight a peak by 1/f, keep the band a whole number of octaves, and fade
its first and last octave with raised cosines (an octave apart they sum
to one, so a sloped spectrum does not pile onto the band's lowest note);
skip frames far under the stem's own loudest. Pearson correlation
ignores a constant, so a level chroma from drums then moves nothing when
summed with pitched stems. `src/lib/audio/analysis.ts`, `chromaOf` and
`restFloor`; docs/audio-engine.md "The key's lean to B".

## Varlock's leak guard refuses a page that shows a sensitive value on purpose (2026-11-30)

`@sensitive` does two things: it redacts the value in Varlock's output,
and it makes the patched `Response` scan every response body for the
value and throw ("DETECTED LEAKED SENSITIVE CONFIG") when it is there.
The report triage's `TRIAGE_NOTIFY_EMAIL` is a person's address, and the
same address is in the member list a project's page and the members page
render, so on dev (the only stage with the variable) those pages
answered 500 to a signed-in member from v0.273.0 until it was noticed.
A value that may legitimately appear in a page takes
`@sensitive={preventLeaks=false}`: still redacted, not scanned for.
Nothing in the tests or the smoke run showed it: the smoke run's bot is
a member of an account whose list holds the address only on dev, and the
unit tests run without Varlock.

## The dev server keeps the packages it loaded for server rendering (2026-11-30)

After `bun add` raised the barmark packages, the browser side of the dev
server picked the new ones up by itself (Vite optimized them again; a few
"504 Outdated Optimize Dep" responses on the first load are that), but the
server side kept the old modules: the chart's HTML still pointed the
score element at `/engraver/0.1.1/…`, a folder `bun run engraver` had
just replaced with `0.1.2`, so the engraver answered 404 and the element
fell back to the package's own copy with a console warning. Tests and the
build read the new packages, so nothing else showed it. Restart the unit
after a dependency bump that server code reads
(`systemctl --user restart stem-shovel-dev`), before checking anything in
a browser. Found on the barmark 0.26 bump.

## Swamp refuses a run whose resource and file share an instance name (2026-11-29)

A method that returns a resource handle and a file handle with the same
name (`writeResource("triage", "triage-X", …)` and
`createFileWriter("triageReport", "triage-X")`) fails after it has done
all its work: "Data output validation failed: Duplicate data instance
name 'triage-X'", and none of the run's data is kept. The Sentry triage
did exactly that, so its nightly workflow failed on every night that
diagnosed an issue (2026-11-25 and 26 in the history) and succeeded only
when there was nothing new; the diagnoses themselves were still in
`.sentry-triage/`. Names are now `triage-<id>` for the record,
`record-<id>` for its Markdown and `patch-<id>` for its diff, in both
extensions. Not `report-<id>`: Swamp's own reports are data named
`report-…`, and the run summary leaves such a name out of "Data
produced". Found when the report triage's first Swamp run failed the same
way (`swamp workflow history search --filter 'status == "failed"'`).

## A "read-only" headless Claude with `Bash(git diff:*)` can write any file, and inherits the user's allow rules (2026-11-29)

The Sentry triage's unattended agent was given `--allowedTools
Read,Glob,Grep,Bash(git log:*),Bash(git diff:*),Bash(git status:*)` and
called read-only. Three things made that untrue, found while building the
report triage on the same call:

- `git diff --output=<file>` writes its output to any path the VM's user
  can write (`git log --output` too).
- `--allowedTools` adds to the settings files, it does not replace them:
  the VM's user-level allow rules (a `Bash(gh pr merge *)` among them)
  applied to the headless session as well.
- Read, Glob and Grep reach the whole filesystem: the main checkout's
  `.env.local`, `~/.config/gh`, the Claude sign-in.

The CLI's `--restricted` flag (2.1.332) closes all three: no shell or
other code-running tool unless `--tools` names one, no user, project or
local settings file, and the file tools confined to the working directory
(`--add-dir` included). With `--tools Read,Glob,Grep --strict-mcp-config`
a real run answered "REFUSED … --restricted confines the file tools to
the working directory" for a Read and a Grep outside it, and listed Glob,
Grep, Read and StructuredOutput as its only tools. `--json-schema` and
`--permission-mode default` still work with it. Both unattended agents
now run that way (`callClaude`'s `onlyTools` in
`scripts/lib/agentProcess.ts`), and each script puts the git history the
agent used to ask for in its brief. The Sentry triage's attended fix mode
is unchanged: its agent edits and runs the tests by design.

## Formatting untrusted files without loading `vite.config.ts` (2026-11-29)

`vp fmt` reads its settings from `vite.config.ts`, which means running
the config: imports, plugins and all. The report triage formats files an
agent wrote, in a worktree where nothing the agent wrote may execute, so
it runs the `oxfmt` binary from the main checkout's `node_modules/.bin`
with `-c <a JSON copy of the fmt settings> --disable-nested-config`
instead: the same output (tabs, the same widths), and no config code is
loaded. Separately, `varlock codegen` (which writes `src/env.d.ts`)
resolves the schema through 1Password, so without an `ops_` token it
fails; a new item is added to `src/env.d.ts` by hand in the generated
style and is regenerated on the next run with the token.
(scripts/report-triage.ts `formatChanged`, 2026-11-29.)

## A `position-try-fallbacks` option is tested without the shift that would make it fit (2026-11-29)

A popover placed with `position-area: bottom span-right` that is wider
than the room to its anchor's right is shifted back inside the viewport
(Chromium 156), which is the clamp a tip on a phone needs. The same box
is still counted as overflowing when the browser decides whether an
option fits, so `position-try-fallbacks: flip-block` never opened such a
tip above its button: both options overflow sideways before the shift,
and the first is kept. Naming the full-width areas as further options
(`flip-block, bottom, top`) gives it ones that fit: centered on the
anchor and shifted inside the viewport. A `position-area` given as a
fallback does not flip the margins as `flip-block` does, so the gap is a
margin on both block sides. From the info tip that stayed where it
opened while the page scrolled (`src/lib/components/InfoTip.svelte`),
measured in a headless browser at 390px.

## jsdom answers yes to `CSS.supports("anchor-name: --a")` (2026-11-29)

Under Vitest's jsdom, `CSS.supports("anchor-name: --a")` is `true` (and
`false` for a property that does not exist), though jsdom lays nothing
out. `supportsAnchor` in `src/lib/utils/anchorFallback.ts` is read when
the module loads, so `placePopover` is a no-op in every component test
unless the test says otherwise first:
`vi.spyOn(CSS, "supports").mockReturnValue(false)` at the top of the
file, then the component by `await import(...)`
(`src/lib/components/InfoTip.svelte.test.ts`). The placement math is a
pure function with its own tests (`src/lib/utils/popoverPlacement.ts`).

## `@barmark/sync`'s `rehashTiming` refuses a chart read in another meter (`meters-differ`) (2026-11-26)

`rehashTiming` (`@barmark/sync` 0.4.3) carries a timing map to a
refinement of its chart only when every played bar keeps its length: it
compares meters by value (6/8 is 3/4, 2/2 is 4/4) and refuses
`meters-differ` otherwise. The listen swap needed exactly that case: a
chart with no `time:` line is read by barmark as 4/4, by the app as the
song's meter, so "Place from chart" aligns a copy with the song's `time:`
line first, and the copy's map must go back to the saved chart. For a
3/4 song `rehashTiming({ chart: copy, timing }, saved)` answers
`{ ok: false, reason: "meters-differ" }` (asserted in
`src/lib/utils/timingOfText.test.ts`). A map with no `beats` holds only
bar starts, so `utils/timingOfText.ts` swaps the hash itself after
checking the bar count, and the result passes `checkTimingMap` against
the saved text. listen's README points at `rehashTiming` for carrying a
map to a refined chart; that holds only when the meters agree. From the
issue #17 review of the listen swap.

## `@barmark/listen`'s placements name sections only by heading or rehearsal mark and count tempo in barmark's beat (2026-11-26)

`alignChart` (`@barmark/listen` 0.2.2) returns `placements` (sections,
key and tempo changes) from its own reading of the chart text
(`chartPadBars` in `dist/align/bars.js`): a bar's section is its heading,
else its rehearsal mark, never a section name in its words, and a tempo
change compares `tempo` in grammar 2.1's beat. The app's reading
(`barmarkChartBars`) also names a section from a bar's words
(`chartSectionName`: a score's read marks sections as `"Chorus" F`), and
counts tempo in the song's unit, the bottom note, so `time: 4/4, tempo:
120` going to `time: 6/8` at the same pulse is 120 then 360 there and no
change in listen. Taking listen's placements would have offered no
sections for a score's read and dropped that tempo change. The app keeps
listen's alignment (bar starts, gate, local costs) and places from its
own bars (`utils/alignedPlacements.ts`, with a test for each case). From
the issue #17 review of the listen swap.

## Without `.env.local`, `bun run format` and `bun run build` stop at varlock, and `SKIP_VARLOCK=1` saves only the first (2026-11-26)

In a worktree with no `.env.local` (no 1Password token), `bun run
format` (`vp fmt`) fails with "[varlock] config is invalid" because it
loads the Vite config, and runs clean as `SKIP_VARLOCK=1 bun run
format`; `check` and `lint` behave the same. `SKIP_VARLOCK=1 bun run
build` builds the server bundle and then fails in SvelteKit's step after
it with "varlock ENV not initialized", before the client bundle (where
the workers are) is built, and `vite.config.ts` says never to set
`SKIP_VARLOCK` for a build anyway. So an agent without `.env.local`
cannot run the real build; bundling a worker alone (`bun build
src/lib/workers/<name>.worker.ts --target browser`) at least shows its
imports resolve for the browser. Seen in the listen swap's worktree
(issue #17); the build passed in the main checkout.

## The varlock Vite plugin inlines non-sensitive `ENV.X`, so a mock of `varlock/env` cannot set them (2026-11-24)

`@varlock/vite-integration` (1.5.4) replaces every `ENV.<KEY>` whose item
is static and not sensitive with its resolved literal as the file is
transformed (`resetStaticReplacements` in its `dist/index.mjs`; an unset
value becomes `undefined`). That happens under Vitest too whenever the
plugin is loaded, so `vi.mock("varlock/env", …)` has no say over those
keys: in `src/hooks.server.ts`, `ENV.VERCEL_ENV` and
`ENV.SHORT_LINK_ORIGIN` are the dev stage's (both unset) whatever the
test puts in its mock. Six tests in `src/hooks.server.test.ts` (the
production front page staying indexable, and the five short-domain ones)
fail under a plain `bun run test` on the lj-bench VM and pass under
`SKIP_VARLOCK=1 bun run test`, which is how CI runs them. Seen cutting
v0.271.0; the same six fail on the commit before that release's work, so
it is the harness, not the change. Sensitive keys are not inlined, which
is why the other mocked values work. Nothing recorded says a plain run
ever passed with this plugin: the move to lj-bench checked
`SKIP_VARLOCK=1 bun run test` on both machines, and the inlining does
not depend on the machine. Fixed the same day: `vite.config.ts` leaves
the plugin out whenever `VITEST` is set (Vitest sets it before the
config is read), so every test run is CI's. replicator, slx-web,
slx-customer-portal and lj-website get the same result from a Vitest
config of their own that never loads the plugin.

## `vercel link` appends `.env*` to `.gitignore` and rewrites `.env.local` (2026-11-22)

`vercel link --yes` (CLI 65.2.0) does more than write `.vercel/`: it
downloads a fresh `VERCEL_OIDC_TOKEN` into `.env.local` and appends a
`.env*` line to `.gitignore`, although the file already ignores
`.env.*`. Seen twice on the lj-bench VM while moving the dev stage
there. The other keys in `.env.local` are kept. The appended rule is
broader than ours (it would ignore a new file such as `.env.schema`),
so after a link: `git checkout -- .gitignore`, and restart the dev
server because `.env.local` changed.

## An older bun downgrades a version 2 `bun.lock` and re-resolves every range (2026-11-22)

`bun install` with bun 1.3.14 in a repo whose `bun.lock` is version 2
(written by the pinned bun 1.4.2) does not refuse: it rewrites the file
as version 1 and resolves every range afresh, some 200 packages moved
(`@ai-sdk/gateway` 4.0.127 → 4.0.152, say) with no warning. Seen on the
lj-bench VM while setting up the dev stage (the reply in
`docs/bench-brief-dev-on-lj-bench-2026-11-22.md`): the lockfile was
restored from git and installed with a copy of 1.4.2 kept beside the
VM's bun, `--frozen-lockfile`. The `packageManager` pin in package.json
does not stop an older bun. On a machine whose bun is behind the pin,
install only with the pinned copy on PATH, and treat an unexpected
`bun.lock` diff after an install as this. The same gap bit Vercel's
build earlier (its bundled bun ignored the v2 file; the entry on
`vercel.json` installing with `npx bun@<pinned>`).

Later the same day lj-bench's bun was raised to 1.4.5 (the old binary
kept as `~/.bun/bin/bun-1.3.14`). 1.4.5 reads the version 2 file as it
is: `bun install`, frozen and plain, reports no changes and leaves
`bun.lock` untouched. So the hazard is a bun older than the lockfile's
version, not any bun other than the pin. The pinned 1.4.2 stays beside
it and the two user units still run it.

## A control inside a third-party element's open shadow root can be hidden with `adoptedStyleSheets` (2026-11-13)

`<barmark-score>` (`@barmark/score` 0.5) draws its Grid / Score switch
inside its shadow root with no `part` and no attribute to leave it out,
so page CSS cannot reach it. Its root is open, though, and the element
never writes `shadowRoot.adoptedStyleSheets` and only replaces its grid
pane's `innerHTML` on a redraw, so a constructable stylesheet appended
to that list from outside (`new CSSStyleSheet()`, `replaceSync(".bms-switch{display:none}")`)
survives every redraw where a `<style>` appended to the root would not
be safe. The view is then driven by the element's `view` attribute (an
attribute, not the property: set before upgrade a property would shadow
the accessor) and read back from its `viewchange` event. jsdom has no
constructable stylesheets, so the call is feature-checked and wrapped
(`ChartHtml.svelte`, `styleShadow`; the same sheet puts the element's
loading and "couldn't be drawn" notes on the look's paper, since they
take the ink's colour and sat dark on the dark page). Fragile by nature: a package release
that adopts its own sheets or re-renders its root breaks it, so the
element's switch would reappear beside ours rather than anything
failing. Asked of the barmark agent as a `part` or a `switch="none"`
attribute would be the clean fix.

## A remote form keyed with `.for()` throws when its key is on the page twice (2026-11-13)

SvelteKit attaches a remote form instance to one `<form>`; rendering a
second element from the same instance throws
`remote_form_multiple_elements` (a 500 to the reader, STEM-SHOVEL-7X).
`deleteComment.for(key)` is one instance per key, so two cards for the
same comment with the same key are two elements on one instance. A
demo's located comment is drawn twice at once: in the review's list and
in the bubble its waveform icon opens (`RecordingReview` hands the same
`card` snippet to `CommentTimeline`). Both used `demo:<id>`, so clicking
the icon threw for anyone allowed to delete that comment, since the
Sessions review shipped on 2026-10-19; the song's own timeline never
did, because its panel and its bubble already keyed apart. The card
snippet now takes where it is drawn ("list" or "marker") and keys by it.
Wherever a snippet with a keyed form can be on screen twice, the key
must say where.

## A click track is not a test signal for Beat This, and a traced ONNX export is only its traced length (2026-11-11)

Two lessons from wiring the tracker (stem-bench Studies 41 and 42). The
bench's first export of small0 had been traced at a short length:
`rotary_embedding_torch` caches its position frequencies and the tracer
baked the slice, so every longer input was rotated wrongly and the
"same weights" read 5-second windows as a different, worse tracker
(downbeat F 0.51 to 0.78 against the package). The export in
`src/lib/server/beatThis/model.json` is static at 1500 frames and
verified against the package to 7e-5; never feed it another length. And
the fixture audio is a drum-kit pattern with bass and a pad on purpose:
the package read a click-only pattern as 200 bpm with broken bars, so a
synthetic metronome proves nothing about this model.

## A same-origin module worker fetches a CDN script the page's CSP would refuse (2026-11-11)

`@barmark/score`'s worker loads `@barmark/engraver` from jsDelivr
(`verovio-url`), fetches it, and imports it from a `blob:` URL. The
app's page CSP (vite.config.ts) allows neither jsDelivr in `connect-src`
nor `blob:` in `script-src`, yet the load works unchanged: a dedicated
worker created from a same-origin URL is governed by the CSP delivered
with its own response, not the document's (only `blob:` and `data:`
workers inherit the owner's), and the worker's JavaScript is served by
Vite or Vercel's CDN with no CSP header (`securityHeaders.ts` carries
none; the CSP is SvelteKit's, on pages). So the engraver's attributes
on `<barmark-score>` were enough. Verified in headless Chromium on dev
and on staging (Vercel): both files 200 from jsDelivr, the score drawn. A
worker served with a CSP of its own would need the CDN in `connect-src`
and `blob:` in `script-src`, as the package README says. (The engraver
is self-hosted since the same day, for a different reason: no third
party at run time.)

A false alarm on the way: the first staging probe reported `TypeError:
Failed to fetch` and the fallback. Playwright's
`browser.newContext({ extraHTTPHeaders })` sends the header to every
origin, and a custom header on a cross-origin fetch forces a CORS
preflight the CDN refuses. Scope a bypass header to the app's origin with
`context.route` instead; the same probe then loaded the CDN files.

## Oxfmt formats a copied vendor file in static/ and breaks its SRI digest (2026-11-11)

`bun run format` rewrote `static/engraver/0.1.1/verovio-module.mjs` (a
byte-for-byte copy of a published package file whose SHA-384 the score
worker checks) and the digest test failed. Oxfmt formats every `.mjs`
under the repo, `static/` included; generated or vendored copies go in
its `ignorePatterns` (vite.config.ts `fmt`, and `lint` for Oxlint), as
`drizzle/**` already did.

## Svelte's element typings refuse a custom event attribute until declared (2026-11-11)

`onscoreerror={fn}` on a `<div>` (the composed `scoreerror` event from
`@barmark/score` bubbling up to the wrapper) type-checks only once
`svelte/elements`' `HTMLAttributes<T>` is augmented in src/app.d.ts
with the attribute; the runtime attaches any `on*` attribute as a
listener regardless. The augmentation is the documented route
(ChartHtml.svelte); a `fallow` or Oxlint rule does not mind it.

## barmark 0.23: an unreadable chord keeps its bar, so "plays" changed meaning (2026-11-11)

Until 0.22 a line with an unreadable chord was left out of
`parseChart().bars`, so `| Xq7 |` had no bar and did not "play"; since
0.23 the bar is kept with an unknown-harmony slot and the error stands.
Four app tests and `reflowChartRows` had assumed the dropped line
(`barmarkChartPlays`, `barmarkChartBars`'s null contract, the AI read's
bar count, the PDF's error-line fixture); a structural error (a `:|`
with no `|:`, a fused rehearsal mark) still drops its line, which is
what an error-line fixture must use now. `chartToPdf` already drew an
`unknown` slot, from the render package's model.

## A duple-bar autocorrelation witness cannot keep a true 6/8 (2026-11-10)

The second witness the app asked the bench to sweep before a 6/8 call
(stem-bench Study 40: keep 6/8 when ac(1.5L) + ac(3L) ≥ r · (ac(2L) +
ac(4L)), L the kept beat) drops the textbook 6/8, which the app's own
synthetic fixtures in `src/lib/audio/analysis.test.ts` showed as soon
as it was coded: with the dotted quarter as the kept beat the 6/8 bar
IS 2L and two bars 4L, so the "duple" side is the strong side on every
real 6/8, and the witness kept 6/8 only where the beat had been
misread. That is why the bench saw "the true calls fall faster than
the false ones" at every threshold. A lag-ratio witness on the kept
beat tests the beat's octave, not the meter; the meter question needs
the accent pattern within the bar, which a log-compressed flux
envelope flattens. The detector now never names 6/8 (v0.259.8).

## barmark's diagnostics carry a `suggestion` worth using; `/_Em` and `:| x3` are grammar (2026-11-10)

`| @A G |` is refused with the suggestion `| @A | G |`, and `| @B "words" C |` with "words go on a bar, not on a rehearsal mark"; a hold as the first member of a group, `F /_Em`, is valid (Em on the and of the beat); a repeat played several times closes `:| x3` (`:|3`, `(3x)` and `"3x"` are errors). A model reading a score fuses the mark with its bar even when the prompt shows the right shape, so the read prompt now says never `| @A F |` and `repairRehearsalCells` fixes it by diagnostic. From Kevin's "You Get What You Want, Then You Don't Want It" score.

## A read cached by its input alone outlives the prompt that made it (2026-11-10)

The score read was cached in Redis for a month under a hash of the file's URL, on the reasoning that the file never changes under its URL (Blob pathnames are never reused). True of the file, not of the read: three prompt fixes in one day were invisible through the cache, since "Read again" cleared the stored row and then got the cached answer back, and only the prompt-independent repairs (`repairRead`, applied on the way out) appeared to work. A cache of model output keys on everything that shapes the output: the input and the prompt (and the model name, when it is not in the prompt). `chartCacheKey` now hashes the URL with `CHART_READ_SYSTEM`. From Kevin's "2FA (To Feel Alive)" still warning after v0.259.5.

## barmark's slots divide a bar evenly; `/` holds a beat and `_` joins two chords in one (2026-11-10)

`| Db7 C7 Bm7 |` in 4/4 is a warning, "3 slots divide 4 beats unevenly", and plays in thirds; the grammar places chords by slots that divide the bar evenly: `| Db7 / / C7 |` holds Db7 three beats, `| Db7 / / C7_Bm7 |` puts two chords in the last beat (a group, grammar 2.2, dotted as `C._D`), and eight slots write eighths (`| Db7 / / / / / C7 Bm7 |`). Slots count the meter's beat: 4/4 takes 2, 4 or 8, 3/4 takes 3 (two is uneven), 6/8 takes 2 or 6 (three is uneven). `(C7 Bm7)`, `[C7 Bm7]`, `_` alone and `.` alone are errors. A model reading a score writes the chord symbols in order with no beats unless told, so the read prompt spells the slot rule out. From Kevin's "2FA (To Feel Alive)" score.

## barmark: a row is a line of text, a repeat may span lines, an ending may not (2026-11-10)

`@barmark/render` draws one row per bar line of the chart text, however many bars it holds, and within a section aligns the rows in shared columns, the widest cell setting its column for every row (a four-chord bar in column two stretches every column-two slash). So row length is an authoring choice, and a model reading a score picks arbitrary breaks unless told. Reflowing by splitting a bar line is allowed across a repeat (`|: A | B | C | D |` then `| E | F :|` parses) but not across an ending: `|1 G | A | B | C |` followed by `| D :|` gives ":| has no |: before it in this section" and "an ending follows the bars of a |: … :| repeat". A repeat whose endings follow must not close with `:|` before `|1` either ("an ending follows the bars of a |: … :| repeat"). `reflowChartRows` (`src/lib/utils/`) keeps a split only when the parse gives the same bars and errors. From Kevin's "Caught You Thinking" score.

## barmark's repeats and endings are line-shaped: `|:` opens a line, `:|` closes one, an ending is a line (2026-11-10)

`parseChart` refuses `| @A |: A | / | D |1 / :|` three ways: "an ending starts its own bar line" (`|1`), "|: must open a bar line and :| must close one", and then a cascade ("/ has nothing before it to hold", "an ending follows the bars of a |: … :| repeat") on the next line. A "bar line" in barmark's diagnostics is a line of text. The accepted shape is `| @A |` (or `|: @A | A |`, the mark as the repeat's first cell), `|: A | / | D |`, `|1 / :|`, `|2 / | A |`, each on its own line; `|1 / :|2 / |` is refused too. A model reading a score writes the repeat as the engraving shows it, on one line, so `repairRepeatLines` (`src/lib/utils/`) splits by diagnostic. `bars` from `parseChart` are played bars (a repeated bar appears once per pass, its `rehearsal` on each); `written` carries the score's measure number. From Kevin's "Not OK Without You" score.

## barmark's chord grammar: alterations in one parenthesis, comma-separated (2026-11-10)

barmark reads `G(omit5)`, `G(no5)`, `D6(omit5,add9)`, `D6(no5)(add9)`, `Gadd9(omit3)`, `F#(b5,omit3)`, `F#dim(no3)` and `C7(#9,b13)`, and refuses `Gomit5`, `Gno5` ("cannot read"), `D6(omit5add9)` ("is not a tone a parenthesis can add"), `D6(no5add9)` ("a chord leaves out only its 3rd or 5th"), `Gadd9omit3` and `F#b5(omit3)` ("cannot read b5(no3)": the altered fifth must sit inside the parenthesis). Notation programs (Dorico, Finale) print alterations stacked one after another with no separator, and a model reading such a score transcribes them run together. `repairChordSpellings` (`src/lib/utils/`) respells an unreadable token the three ways and keeps the first that parses. Probed 2026-11-10 against barmark 0.22 with `parseChart`, from Kevin's "Hard to (For)get" score.

## Study 38: a visitor who types nothing gets a chart as good as one who types the artist's tempo, and free tempo is where the next work is (2026-11-10)

The bench's Study 38 (stem-bench REPORT.md, registration
docs/BRIEF-STUDY38.md there) drafted charts with no visitor input at
all: madmom's downbeats as the bar lines, its median beat as the tempo,
its beats per bar as the meter, the v0.200 key. 106 drafts, $3.84.

1. Modern songs: all ten Josh Woodward slots with artist-chart truth
   land within two roots of the declared-grid draft or above it, eight of
   ten good, none confidently wrong. The two 6/8 songs that Study 35
   charted three bars long per bar come out 24/26 and 40/42 with no meter
   typed, because madmom's three-beat bar at the dotted quarter is the
   bar. Specification for automatic mode, now backed by data: tracker's
   bar as read, shorter bar preferred when two fold, no tempo-confidence
   refusal (retired; Studies 35 and 36b showed it does not separate right
   from wrong), no harmonic-rhythm correction (Study 37).

2. Solo acoustic guitar (GuitarSet, steady tempo, 36 excerpts): drafts
   on madmom's bars average 96 percent roots against 99 on the annotated
   bars; 24 of 32 good. The remaining cost is the chord reader's
   qualities (86 to 89 percent; sevenths the sheet does not name), not
   the bar. On this drumless audio Beat This's downbeats beat madmom's
   (F 0.97 against 0.69; bar strict 86 against 61 percent), the reverse
   of the full-band result.

3. Free tempo (Winterreise, voice and piano, 24 songs): every draft
   confidently wrong, roots 41 percent against the chord sequence and 67
   against the per-bar truth. Two causes, both structural: madmom's DBN
   does not follow rubato (downbeat F 0.39; Beat This 0.68), and the
   material changes chord 1.5 times per bar, so a one-chord-per-bar chart
   is bounded near 50 percent before any error. For Kevin's acoustic-demo
   target this means (a) the automatic grid on free-tempo material should
   come from Beat This's downbeats, not madmom's, pending Study 39, and
   (b) the draft format needs a two-chords-per-bar slot before free-tempo
   charts can be graded fairly or shipped.

4. Five of 72 guitar drafts came back from the gateway as empty or
   cut-off text; on retry three were empty again with finish reason
   `content-filter`, so the gateway's safety filter stops the chart draft
   on three particular acoustic excerpts, reproducibly, on an input of
   note lists and chord hints. The pipeline labels these refused. The app
   should treat a content-filter stop on a draft as a visible, retryable
   outcome rather than a silent empty chart, and log the finish reason.
   Done in v0.259.8: the AI SDK's `generateText` result carries
   `finishReason` (`stop`, `length`, `content-filter`, `other`, …) beside
   its `text`, and an empty `text` says nothing on its own; the draft call
   now logs the reason with each empty answer, and after the second one
   throws a `DraftStoppedError` carrying it, which the remote function
   turns into the chart built from the detected chords plus a leading
   warning that says why the AI's is missing (`src/lib/utils/draftStopped.ts`).

## Study 37: chord changes cannot pick the bar's octave, and a chart drafted at half the bar loses nothing (2026-11-10)

The bench's Study 37 (stem-bench REPORT.md, registration
docs/BRIEF-STUDY37.md there) tested the two ways of closing the gap
between a tracker's 70 percent strict bar and its 90 percent folded bar.

1. A harmonic-rhythm period witness (score candidate bars by how often
   chord changes fall on bar lines and how rarely inside them) is net negative in 4/4 on every base system (corrected 2026-11-13: first "on every base system"; it helps on the 6/8 bases of madmom and production): on Beat This's 223 songs in 4/4 it fixes
   1 folded reading and breaks 30 correct ones. ChordMini's segments carry
   60 to 124 changes per song, mostly inside-the-bar flicker, so any
   stability term votes for the shorter bar. Do not build this witness
   into the grid; the existing per-bar chord vote (Study 31's w4) is a
   phase witness and stays, but the period is not readable from chords.

2. Drafting at half the declared bar, the trackers' common error, costs
   nothing: let-it-in, same-boat and im-letting-go at twice the declared
   bpm grade 20/21, 16/18 and 33/33 roots against 18/21, 15/18 and 28/33
   at the declared bar, and two drafts cross into the good class. Merging
   identical neighbours brings the chart to 98, 56 and 51 bars against the
   declared-grid drafts of 120, 74 and 58, because the merge also collapses
   the song's own repeats. So the automatic grid should take the tracker's
   bar as read, prefer the shorter candidate when two fold into each
   other, and present the merged progression; the metrical octave needs no
   detector.

3. The Study 35 compound-meter units fix is confirmed where it costs
   money: gravity and my-favorite-regret drafted at the adapter's true 6/8
   bar grade 23/26 and 40/42 roots against 16/26 and 26/42 at the misread
   bar. Which songs are in 6/8 is still unsolved for every system (Study
   36b), but once the meter is known the chart is right.

## `<barmark-score>` refuses a chart with any parse error and keeps the reason to the console (2026-11-10)

Kevin's chart read by the AI from a PDF: the grid drew it, Score said
"The score couldn't be drawn" and nothing else. `@barmark/score`'s
`engraveChart` exports the chart with `exportMusicXml`, which returns
`{ ok: false, diagnostics }` for a chart with an error-severity barmark
diagnostic or no bars (and `tooLarge` past the budget), and the element's
`#fail` writes the bare note into the shadow root while `console.warn`
gets `the score couldn't be drawn: Line N: message`. No event or
attribute carries the reason. The app runs the same export on the server
(`chartScoreRefusal`, the package's `refusal()` wording) and shows it on
the Chart tab; a `scoreerror` event on the element would let it follow
the element's own attempt instead. @barmark/render draws a chart with
errors regardless, so a chart can look fine as a grid and refuse as a
score.

## Study 36b: on 261 modern songs the detector's bar is right one time in three, an off-the-shelf tracker three times in four, and the detector's own 6/8 call is its largest error (2026-11-10)

The bench's Study 36b (stem-bench REPORT.md, registration
docs/BRIEF-STUDY36B.md there) ran this repo's v0.200 detector port and
two open trackers (Beat This!, madmom) over the whole Josh Woodward
catalog, 261 songs with the artist's declared tempo and meter and 244
paired instrumental mixes, at zero model spend. Bar period strict
within 4 percent / folded at an octave / meter right: detector 36 / 67
/ 69 percent; Beat This 70 / 90 / 85; madmom 66 / 89 / 85. On 4/4
straight songs the trackers are at 73 to 76 strict against the
detector's 38.

Three things to act on.

1. The detector names 6/8 on 63 of 223 4/4 songs (28 percent), 56 of
   them straight, every one because `subdivision` read 3, and 59 of those
   63 bars come out at no metrical fold of the truth at all. This is the
   peaceful-dreams confound (Study 11b, mirror-138 in 11c) at catalog
   scale: the sub-beat test fires on straight running eighths and the
   ladder builds a bar the song does not have. The instrumental mixes
   show it is not the voice (42 of 208 there). The meter label needs a
   second witness before it is allowed to triple the bar; until then,
   treat a subdivision-3 read on a song whose beat autocorrelation is
   duple as 4/4.

2. The tempo-confidence refusal does not separate right from wrong on
   261 songs (strict-right median 0.762, wrong median 0.685; at 0.84, 12
   right and 11 wrong pass). Study 35's "do not ship it" stands.

3. When a tracker's bar disagrees with the declared one, it is a half
   bar (finer grid) three and a half times more often than a double bar,
   and the half readings sit on songs declared around 72 bpm, the double
   ones around 212. A chart built on the finer grid can be merged into
   the coarser one without losing a chord, so an automatic grid should
   prefer the shorter bar when two candidates fold into each other.

Compound meter is unsolved for every system here (strict 8 to 35
percent on the 37 songs in 6/8); the voice is not what trips anything
(Beat This fixes 10 failures and breaks 11 passes when the vocal is
removed). Nothing else to change yet; Studies 37 and 38 (bench) take
the harmonic-rhythm witness and the automatic re-draft on a tracker's
bar.

## Study 36: the field's downbeat trackers find the bar the detector cannot, and madmom's bar earns the automatic-mode re-draft (2026-11-10)

The bench's Study 36 (stem-bench REPORT.md, registration
docs/BRIEF-STUDY36.md there) ran Beat This! (final and small
checkpoints), madmom's RNN+DBN downbeat tracker and this repo's own
v0.200 detector port, at zero model spend, over the 23 recordings the
program has bar-level truth for. Three readings matter here.

First, on the ten Josh Woodward songs the detector gets the bar period
strict on 3, folded at an octave on 7; madmom gets 7 strict, 10 folded;
Beat This 6 to 7 strict, 8 to 9 folded. On the three jazz 78s every
neural tracker reads the bar the detector halves (livery 1.46 s against
2.71; dippermouth 1.28 against 2.56) and madmom places downbeats within
70 ms on 66 to 96 percent of bars, with bar counts 114/114, 52/53 and
126/125, which is Study 34's tempo-following result without any declared
tempo supplied. The registered decision rule picked madmom's bar for
Study 38's automatic re-draft; no Beat This variant qualified (one
clean failure on a straight 240-bpm 4/4 song by the small model, a
half-bar downbeat phase on dippermouth by all three variants).

Second, 6/8 in automatic mode: the detector gets gravity's bar EXACTLY
(eighth pulse 145.9, subdivision 3, bar 2.466 against 2.5), so Study
35's confidently-wrong draft on that song was the declared-tempo units
disease alone and the input adapter remains the whole fix there. The
trackers are worse on compound meter than this repo is: Beat This has
no compound class and reads both 6/8 songs as three-beat bars; madmom
with a 6 class names them but then hears sixes in 4/4 jazz. If a
tracker ever replaces the detector for the bar, keep the detector's
subdivision read for the meter label.

Third, what a tracker costs: 27 to 47 s per song for Beat This final
on 16 CPU threads, 32 to 40 s for madmom's RNN, and the 8 MB small
checkpoint is NOT reliably faster on CPU because the mel front end
dominates. A browser port would need WebGPU (onnxruntime-web) to be
interactive; that measurement is Study 38's. Nothing to change in the
app yet; the Study 35 adapter ask stands. Study 36b (261-song census
against the artist's declared tempo and meter, paired instrumental
mixes) is running; its numbers arrive in a day.

## Study 35: a visitor typing the artist's own 6/8 tempo gets a chart three bars long per bar, and the holds cannot see it (2026-11-09)

The bench's Study 35 (stem-bench REPORT.md, registration
docs/BRIEF-STUDY35.md there) ran declared mode on ten modern CC BY
recordings whose artist pages state tempo, key, meter and chords. The
good news is real: every 4/4 grid landed 0.0 to 1.4 percent off
declared, five of ten drafts graded good (three of them perfect-root:
afterglow 15/15, cherubs 28/28, goodbye-to-spring 43/43 at a declared
240 bpm) and three more sat at 83 to 86 percent. But both 6/8 slots
landed confidently wrong AND saved, and the cause is this repo's known
units disease on a path the 1e120b2e fix does not reach: the artist
writes compound tempo in dotted quarters, the declared chartless path
reads typed tempo as beats of the bar per minute (measures.ts, "6/8 at
120 = 120 eighth notes a minute"), so the declared bar comes out three
times too long. GENERATED_MAX_GRID_DRIFT is blind by construction — it
measures the landed grid against the same misread value and reports
0.0 to 1.4 percent. The fix is an input adapter, not a threshold: ask
the visitor (or assume) which note their tempo counts in compound
meter, or offer the x3 reading when the meter is 6/8 and the typed
tempo is slow. Two more Study 35 readings matter here: the 0.84 tempo
confidence refusal INVERTED out of sample (it refused both right
detections and passed only wrong ones — do not ship it), and the
exploratory tempo-following DP tracker recovered livery-stable-blues
to 89.6 percent roots against 17 to 31 for every fixed comb, which is
the strongest case yet for tempo-following in the @barmark/listen
design.

## A played bar's `tempo` is in barmark's beat, not the app's: compound-meter charts were timed three times too long (2026-11-09)

Found reviewing the `@barmark/listen` design against the app. barmark's `PlayedBar.tempo` counts grammar 2.1's beat of the `time:` meter in force, the dotted quarter in 6/8, while the app counts a meter's bottom note everywhere (`chartBarSeconds`, the song's changes). The draft path converted on the way **out** (`barmarkTempo`, 2026-11-07), but `barmarkChartBars` read a chart's own tempo line straight **in**, so a 6/8 chart at `tempo: 40` got bars of 9 s where the song plays 3 s, and a `[6/8]` bar in a 4/4 chart at 120 got 3 s where it lasts 1.5 s. Nothing had hit it (no compound-meter song had been aligned from a chart with its own tempo line), but every chart "Generate chart from the stems" saves carries one. Two things to know: the conversion is `tempo × time.n / beatsOf(time)` on the `time:` meter, and `PlayedBar.time` is present **only** on a bar with a one-bar meter of its own (`tempo:` keeps counting the `time:` meter's beat there, "so a short or odd bar never changes speed"), so such a bar's bottom-note bpm differs from its neighbors' without the tempo having changed. `ChartBar` now carries `bpm` for the bar's own seconds and, on those bars only, `tempo` for the song's.

## A spectral-flux onset envelope reads onsets early by most of its window (2026-11-08)

From porting stem-bench Study 27 (recipe v5) into the app. `onsetEnvelope`
(audio/analysis.ts) stamps each frame at its window's start, and the flux
peaks as an onset enters the 2048-sample window (93 ms at 22 050 Hz), so
the envelope's peak sits before the sound: measured on synthetic hits, a
hard onset reads 70–75 ms early, a 10 ms attack 68 ms, a 30 ms attack 60 ms,
an 80 ms attack 54 ms. Recipe v3 (ends only) never showed it: the middle
kept the warping's own starts, which the chromagram places within a hop.
Recipe v5 slides the whole grid onto the envelope's lattice and would have
put every bar 70 ms early; the app adds the lead back
(`ONSET_ENVELOPE_LEAD_SEC`, 0.07 s). Lesson: any time base read off a
framed analysis needs the frame's reference point stated (start, center
or the peak's position within it), and any "lands on the lattice" claim
measured through the same envelope inherits its bias: Study 27's 50–70 ms
residuals on the real songs are this lead.

## Two copies of Svelte's server runtime in dev SSR null the component context (2026-11-08)

From Sentry STEM-SHOVEL-7B: `GET /` on the dev server threw
`Cannot read properties of null (reading 'r')` at Piano.svelte's `onDestroy`.

- **`ssr_context` is module state.** Svelte's renderer sets it just before a
  component body runs; `onDestroy` reads it from `svelte`'s server entry. If the
  dev SSR graph holds two copies of the runtime, the component reads the copy the
  renderer never set.
- **SvelteKit's `page` reads it too.** In dev, `page.url` and the other
  `$app/state` getters call `getContext`. A throw there is reported as
  `state_read_outside_render`, even during rendering: Sentry STEM-SHOVEL-49,
  `page.url` in +layout.svelte's `<svelte:head>` on `GET /` and other routes.
- **One Svelte.** vite.config.ts dedupes `svelte` and keeps it out of
  `optimizeDeps`, so a re-optimisation or hot reload cannot load a second copy.

## An onset envelope over a whole song costs more than the warping it feeds (2026-11-08)

From timing `alignChart` stage by stage after the Study 26c repair landed.

- **The DTW is not the cost.** Two warpings of 1,500 chroma frames took
  0.19 s; the repair's onset envelope, 12,000 FFTs of 2048 points at
  22,050 Hz, took 1.55 s, half of the whole alignment. Measure before
  optimizing the part with the scary name.
- **Two real frames per FFT.** Audio frames are real, so frame A goes in
  the real part and frame B in the imaginary part of one complex FFT, and
  `A[k] = (Z[k] + conj(Z[N-k])) / 2`, `B[k] = (Z[k] - conj(Z[N-k])) / 2i`
  separate them: half the FFTs, the same magnitudes to rounding.
- **`Math.hypot` is slow.** Three times the cost of
  `Math.sqrt(re*re + im*im)` per bin in both Node and the browser; it
  guards against overflow that audio magnitudes never approach.
- **A worker per independent analysis.** The envelope needs only the
  recording, so it runs beside the chromagram-and-warping worker and the
  wall time is the longer half, not the sum.

## The median bar length of a DTW alignment is skew-biased; an onset comb at the declared tempo is not (2026-11-07)

From porting stem-bench Study 26c's ends repair into `src/lib/audio/alignmentRepair.ts`.

- **Do not take a tempo from the median of aligned bar lengths.** When
  a subsequence DTW compresses a song's ends, the compressed bars pull
  the median down (1.70 s where the true bar is 1.82 s on Letter
  Lands), and a least-squares slope over the middle is still 1 % off.
  A joint comb over the onset envelope, searching ±10 % around the
  chart's declared bar with a coarse-then-fine step, lands within
  0.02 % on all four MMKK songs. The declared tempo is the prior that
  makes the comb cheap and safe; the app always has it.
- **A quarter bar is the slide fence.** Sliding an extrapolated end to
  the onset-energy maximum within ±0.5 bar reaches the backbeat and
  moved an intro by 0.60 s; ±0.25 bar is load-bearing.
- **A refusal is a wrong-chart detector.** When fewer than half the
  bars sit within a quarter period of the middle's line, the chart does
  not describe the recording. The bench's own fixture for Eat All the
  Clocks carried 15 phantom bars and was refused; the band's real 71-bar
  chart passes. Stage copies drift too: dev's Letter Lands chart had 80
  bars to production's 76 until Kevin fixed it.

## The chart alignment's weak ends are real in the app: bar 1 eight seconds late and half-length bars on Letter Lands (2026-11-07)

Found when the player first followed an aligned timing map (`utils/barGridOfTiming.ts`,
docs/audio-engine.md "The chart built from the detections").

- **Study 12's caveat shows up whole.** The bench found the first and
  last boundaries of the DTW alignment the weak ones. On Letter Lands
  (music from 0:00, 132 bpm 4/4, a 1.82 s bar, a 142 s recording, an
  80-bar chart) the alignment put bar 1 at 8.06 s, made the first seven
  bars 0.9 s long (half bars), settled on a 1.5 s median, and ended at
  126.8 s. Placing sections survives this (a section boundary mid-song
  lands within a tenth of a second, as the bench said), but a bar grid
  does not: the transport read "-8 | 3" at 0:00, counting back through
  the squeezed bars.
- **A by-product needs its own gate.** The map was saved because the
  alignment ran, not because it was good; `checkTimingMap` only checks the
  map's shape against the chart. The fit to the recording is a separate
  question, answered with the song's own numbers (`startAt`, the declared
  bar, the alignment's `firstSound`) and the alignment's `controlCost /
  cost` ratio (a wrong chart cost 8.6 to 16.3× the right one in Study 12).
- **The stored `chord` on a model run can lie.** Unrelated but found the
  same hour: runs stored under the bench's table carry `min6` as `m`; the
  `label` is the truth, so readers spell from it.

## barmark counts the dotted quarter in 6/8, so a stored "120" is `tempo: 40`; `@barmark/sync` never throws; `harteToBarmark` turns `X` into `?` (2026-11-07)

Found adopting `@barmark/sync` 0.1.0 for the chart draft
(`src/lib/server/chartBuild.ts`; docs/audio-engine.md "The chart built
from the detections").

- **Tempo units differ.** barmark's `tempo:` counts grammar 2.1's beat,
  which is the dotted quarter in a compound meter (6/8, 9/8, 12/8); the
  app stores the meter's bottom-number unit (`audio/measures.ts`, a
  meter with no `beatUnit`). A 6/8 song stored at 120 is barmark
  `tempo: 40`; pass `value × beatsOf(meter) / meter.n` for a tempo and
  for every tempo change, or pass no tempo and let the builder derive
  one from the grid (it folds half- and double-length bars before taking
  the median, so a grid that marks half bars still gives the song's
  tempo). Checked in node: a 6/8 grid of 2-second bars with no tempo
  writes `tempo: 60`.
- **The builder never throws**, including on garbage: an unusable grid
  (fewer than two usable starts) comes back as `chart: ""` and
  `timing: null` with a `grid-unusable` error diagnostic, so a caller
  has to check for the empty chart, not catch. Twenty diagnostic codes,
  three severities; `info` ones (`meter-assumed`, `key-respelled`,
  `pickup-ignored`) are noise for a user.
- **Spellings changed under the table's feet.** `harteToBarmark` keeps
  what the bench's `chart-symbols.json` collapsed: `C:min6` → `Cm6`
  (was `Cm`), `C:hdim7` → `Cm7(b5)` (was `Cdim`), `C:minmaj7` →
  `Cmmaj7` (was `Cm`), `A:min7/b7` → `Am7/G`; `N` → `N.C.` as before,
  but `X` (the model's "no chord I know") → `?`, where the table said
  `N.C.`. Anything that matched on `"N.C."` for silence now sees `?` on
  a bar the model could not read; a `?` slot is not a hold and is never
  written as `%`. Stored runs carry the model's `label`, so the new
  spelling is a re-spelling on read with no job re-run.
- **`keyFromText` reads detectors' prose.** "E♭ major", "C♯ minor",
  "Bb Maj", "G# major" and "A mixolydian" all parse;
  `conventionalKey` picks the fewest accidentals (G♯ major → A♭) and
  `printKey` writes the `key:` form (`Eb`, `C#m`, `A mixolydian`). The
  app's `SongChangeSchema` already named "F#m" as the stored form, while
  the detectors wrote "E♭ major": one util at the boundary
  (`utils/barmarkKey.ts`) settles it.
- **The grid must cover the music.** Chords outside the grid are dropped
  with `outside-bars`, never guessed: on Letter Lands the chord model
  hears chords from 0 s while an aligned grid starts at 7.15 s and ends
  17 s before the outro, so an intro and an outro vanish from a chart
  built on that grid. The declared tempo's grid from `startAt` to the
  duration covers everything; an aligned grid wants extending first.

## @barmark/musicxml 0.6.0: the title round-trips as a text line, and the importer's messages name its CLI (2026-11-07)

Importing the package's own export of a chart with a `title:` directive
(`exportMusicXml` → `importMusicXml`) gives `title: Lead Sheet Test` as a
line after the first `## Section` heading, where barmark reads it as text,
not as the title: the export writes the directive as a `<words>` direction
on measure 1 rather than a `<work-title>` or credit, and the import
carries words back as words. The chart still plays; the title shows as a
text line in the first section. Reported to Kevin (his package); the app's
"Chart from score" leaves it to the member to edit. Separately, the
importer's "no chord symbols" error ends "Import one as note sets with
--part", a hint for its command line: `tidyScoreDiagnostic` strips it
before the message reaches a notice. Seen building "Chart from score".

## librosa's CQT bakes into a sparse plan; ffmpeg `-ac 1` is the arithmetic mean; onnxruntime-web runs in Node (2026-11-06)

From porting ChordMini's front end for the chord model (docs/audio-engine.md "The chord model"; src/lib/server/chords.ts, src/lib/utils/chordminiCqt.ts).

- **librosa's `cqt` need not be ported, only evaluated.** With `scale=True`
  and `sparsity=0.01` it is a fixed recipe: one early 2:1 halving of the
  signal, then per octave an STFT of `n_fft` (512 here) at a halving hop,
  multiplied by a sparse complex kernel matrix (1818 coefficients across 144
  bins), each octave then halving the signal again. Dumping the kernels
  (pre-multiplied by `sqrt(sr_octave / sr)` and `1/sqrt(length)`) to JSON and
  evaluating that in TypeScript reproduces librosa 0.11 to 3e-5 on a
  synthetic clip. Two details that cost time: the STFT is **rectangular**
  (the Hann window is already in the kernel), centered with `n_fft/2` zeros
  of constant padding, and the frame count is `1 + floor(len / hop)`,
  trimmed to the shortest octave; and `scale=True` multiplies by √2 after
  every 2:1 resample (`resample(..., scale=True)`) and `fix_length`s to
  `ceil(n/2)`.
- **librosa's resampler is soxr (`soxr_hq`), and a Kaiser FIR stands in for
  it.** A 255-tap `scipy.signal.firwin(255, 0.48, window=("kaiser", 12))`
  applied zero-phase (delay 127, constant padding) and decimated by two
  matched soxr's chord frames 100 % on two real songs (max feature
  difference 0.05 in log space, far under the margin between chord
  classes). Anything sharper than 0.48 leaks the top of the band into the
  next octave's lowest bins.
- **`ffmpeg -ac 1` downmixes stereo as `(L + R) / 2`**, the arithmetic mean
  (verified against a decode of both channels), the same as the bench's
  runner and librosa's `to_mono`. Not the `-0.5 / sqrt(2)` pan law of a
  mixing console: the model is trained on the mean, so keep it.
- **onnxruntime-web runs in Node from its `node` export** (`import
  "onnxruntime-web"` resolves `dist/ort.node.min.mjs` under Node) with the
  `wasm` execution provider; it loads the 14.8 MB `.wasm` beside it. 0.7 s
  to load the 17 MB ChordMini graph and about 0.9 s per group of 16 windows
  on one thread, so two seconds for a four-minute song. The alternative,
  `onnxruntime-node`, ships a 46 MB platform binary that Vercel's tracer
  cannot see through its dynamic `require`, and a 294 MB package; the wasm
  path needs no native module. The model goes in a JSON file as base64 so
  the tracer packs it: a `.onnx` next to the code is a static file the
  function never gets (CLAUDE.md, "Shipping a file with a function").
- **Models in a child process, as the notes job**: ORT's wasm backend holds
  the event loop for the whole run, so the jobs function runs it in
  `execFile(process.execPath, ["--input-type=module", "-e", script, …])`
  with the package's URL from `import.meta.resolve`, as `notes.ts` does for
  Basic Pitch.

## Swamp's scheduler is `swamp serve`; a local extension's version must be zero-padded CalVer; headless Claude Code needs its normal mode (2026-11-06)

From building the Sentry triage pipeline (docs/security.md "Sentry triage") and the serve daemon for it.

- **Swamp schedules workflows, but only under `swamp serve`.** A workflow's `trigger.schedule` (cron) plus `trigger.inputs` fires from a running serve, with `swamp workflow schedule list/pause/resume` to manage it; nothing fires from the CLI alone, and missed runs are not caught up. serve needs a swamp-club credential with the `serve:*` scope: the collective token the VM runs every command with has only `extensions:*`, and `swamp serve` exits with "Your collective token lacks the serve:* scope". The systemd user unit `swamp-serve-stem-shovel.service` runs serve through varlock like the dev server, so no secret sits in the unit; it ran once Kevin rotated the token to one with the scope (serve lists the schedule in `/health`).
- **A local extension registers itself** (`.swamp/bundles/`, re-bundled when a command loads the catalog), but a `version` that is not zero-padded CalVer (`2026.11.06.1`, not `2026.11.6.1`) fails validation silently from `swamp behavior create`'s point of view: it reports "Unknown behavior type" and lists the others. `swamp doctor extensions --verbose` names the real reason. `files` specs take `contentType`, not an extension.
- **The component tests flake under CPU load.** `studioQueue.svelte.test.ts`'s Retry assertion failed once in the triage's test gate while the dev server and a lint ran beside it, and passed three times alone; an earlier full run under load had two failures that did not reproduce either. The gate runs `vp test run --retry 2`, so a retried test is not a finding; a test that fails twice is. A unit test can time out the same way: the warm-route test that imports the Idea Recorder's load module to compare configs passed Vitest's 5 s default twice in full runs on 2026-11-06 (transforming that module tree under load) and passed alone every time; it carries a 30 s timeout now.
- **`claude -p` from a subprocess works with the VM's login, but not with `--bare`**: bare mode skips the stored OAuth credential (it answered "Not logged in"); without it a one-word prompt answered fine. Unset `CLAUDECODE` and `CLAUDE_CODE_ENTRYPOINT` when launching from inside a session. One trivial headless call cost about half a dollar on the default model: pass `--model` for anything that runs on a schedule.

## Bunny Fonts' CSS API started handing out jsdelivr URLs, and the CSP blocked every web font (2026-11-06)

- **What happened.** Production rendered system fonts: the browser console showed `cdn.jsdelivr.net/fontsource/fonts/noto-sans@5.3.0/…woff2` blocked by `font-src 'self' data: https://fonts.bunny.net`. UnoCSS's `presetWebFonts` bunny provider fetches `fonts.bunny.net/css?…&display=swap` when the config loads, and since 2026-11-05 that endpoint answers with jsdelivr file URLs (without `&display=swap` it still returns bunny's); lj-website lost its fonts the same day (its commit 4cd52510). On the dev server the same config still produced bunny URLs, so the breakage was only visible on a deployed build.
- **The fix, lj-website's.** The ten latin and latin-ext woff2 files (Noto Sans 400/600/700, Noto Serif 400 regular and italic, OFL) live in `static/fonts`, declared by `@font-face` rules in a UnoCSS preflight with the provider's unicode ranges, with the family stacks in wind4's `theme.font`; `font-src` is `'self' data:`; the two latin sans faces are preloaded from `src/app.html`. `presetWebFonts` is gone, and with it the build-time fetch that CI's test job had to skip (the a9e255a entry below).
- **Lessons.** A font provider's CSS answer is a dependency that changes under you; self-host what a CSP names. And `mono: "Noto Mono"` had never matched a face the provider had, so the monospace text was always the system's: check the emitted `@font-face` rules once (`curl localhost:5173/__uno.css`), not the config.

## The VM's egress IP changed and the firewall's bypass rule silently stopped matching (2026-11-06)

- **What happened.** Right after the v0.228.0 deploy, every request from the VM to production, staging and the deployment's own URL answered 429 with `x-vercel-mitigated: challenge` ("Vercel Security Checkpoint"): the home-page version poll, the Swamp site audit (every step failed) and a headless Chromium left on the page for 90 s all got the checkpoint, while other Vercel sites answered the VM normally and the function logs showed real visitors being served. The project's firewall has the managed Bot Protection ruleset on with the challenge action, and the custom rule "Agent VM bypass" (action Bypass, `ip_address eq <VM egress IPv4>`) that lets this VM through still named 45.250.253.163; `curl https://api.ipify.org` showed the VM now leaves through 185.209.178.21.
- **The fix.** The rule's condition updated to the new address through the CLI's API passthrough, `vercel api "/v1/security/firewall/config?projectId=…&teamId=…" --method PATCH --input body.json` with `{"action":"rules.update","id":"rule_agent_vm_bypass_g976HV","value":{…the whole rule…}}`; the active configuration moved from version 14 to 15 at once, with no publish step, and the next request from the VM was a 200. The claude.ai Vercel MCP connector answers 404 "Seawall Config not found" for this project's firewall config, GET and PATCH alike, so the CLI is the way in. Vercel evaluates system bypass, system mitigations, attack mode, IP blocks, custom rules and then the managed rulesets, so a custom Bypass rule placed before Bot Protection is enough.
- **Lesson.** A blanket 429 from this VM against every route of one project, with other Vercel sites fine, means the bypass rule's address is stale, not an outage: check the egress address before anything else. The address is not under our control and can change with the VM's host.
- **Since then.** The address no longer matters: a second rule matches the header `x-smoketest-token` (slx-web's smoke test uses the same shape, because GitHub's runners have no stable address), the scripts send it to the stage's own origin alone (`scripts/lib/smoketestHeaders.mjs`), and `bun run firewall:smoketest` writes the rule (docs/security.md "Bot protection and the smoke-test token"). Two more things met on the way: the firewall's `PATCH /v1/security/firewall/config` edits the active configuration directly (the version went 14 → 15 with no publish), where slx-web's notes say `vercel firewall rules edit` stages a draft for `vercel firewall publish`; and the claude.ai Vercel connector answers 404 "Seawall Config not found" for this project's firewall, so the CLI's `vercel api` passthrough is the way to read and write it. The address rule itself was switched off the same day and removed with `{"action":"rules.remove","id":"…"}` (config v18), the header rule alone remaining.

## pdfkit's built-in fonts drop ♯ and ♭; a font ships as a Vite `?inline` asset; `@barmark/render` does not export its chord typesetting (2026-11-05)

Found drawing the documentation PDF's chart from barmark's model
(`src/lib/utils/chartToPdf.ts`, `src/lib/server/documentation.ts`).

- **WinAnsi fonts cannot encode music glyphs.** pdfkit's Helvetica,
  Times and Courier are the 14 standard fonts in WinAnsi, so `♯`, `♭`,
  `°`, `ø` and `∆` are silently dropped from the page (the bench's
  Study 5 found the same in its own PDF generator). Any PDF text that may
  carry a chord needs an embedded font. The renderer's Edwin
  (`static/fonts/barmark/Edwin-Roman.otf`, 120 KB, OFL) has those glyphs
  but not ♩, the segno, the coda or the fermata (checked with fontkit's
  `hasGlyphForCodePoint`, which pdfkit depends on): tempos print as
  "124 bpm", directions as words, the fermata as a drawn arc and dot.
- **Shipping a binary with a function:** `import url from
  "…/Edwin-Roman.otf?inline"` gives a `data:font/otf;base64,…` string at
  build time (Vite's asset plugin, in Vitest too), `Buffer.from(url.split(",")[1],
  "base64")` is what `doc.registerFont` takes, and the built chunk under
  `.vercel/output/functions/*/…/chunks/documentation.js` carries the
  base64, not a path, which is what the adapter's tracing needs
  (CLAUDE.md "Shipping a file with a function"). `vite/client` already
  declares `*?inline`, so no ambient type is needed.
- **`@barmark/render`'s export map** has only `.`, `./element` and
  `./fonts/*`, and the index does not export `typesetChord` or `glyphs`
  (`dist/chord.js`), so a deep import fails with
  `ERR_PACKAGE_PATH_NOT_EXPORTED`. The app carries copies
  (`utils/typesetChord.ts`, `utils/accidentalGlyphs.ts`) until the
  renderer exports them; a barmark issue would remove the copies.
- **`layoutChart`'s `block.columns` counts every cell**, fermata,
  direction and rehearsal cells included, so a drawer that gives those
  cells a narrow width must divide the row by the section's widest count
  of _bars_, not by `columns`.

## Sentry's issue-alert `rules/` endpoints are gone; alerts are detectors and workflows on the region host, and a member is not a user (2026-11-06)

From wiring an email alert to the `nightly-smoke` cron monitor (docs/security.md "Nightly, from GitHub").

- **`/api/0/projects/<org>/<project>/rules/` and `/organizations/<org>/combined-rules/` answer an HTML 404** on `sentry.io`, `us.sentry.io` and the org host alike, with a token that carries `alerts:read` and `alerts:write`. The alerts live in the newer model: `GET /organizations/<org>/detectors/?project=<id>` lists the sources (an `error` monitor, the `issue_stream`, and each cron monitor as a `monitor_check_in_failure` detector), and `/organizations/<org>/workflows/` the automations, each with `detectorIds`. A cron monitor arrives with an empty `workflowIds`: nothing mails on its failure until a workflow is connected, and the monitor's own `alertRule` field was null.
- **Those endpoints want the region host.** `GET /api/0/organizations/<org>/` gives `links.regionUrl` (`https://us.sentry.io` here); `sentry.io` serves the control-silo endpoints (the project, members, monitors) and 404s for the rest.
- **The email action's `targetIdentifier` is the user id, as a string of digits**, not the organization member id: the members list carries both (`id` is the membership, `user.id` the user); the membership id is refused as "User does not belong to this organization", and a blank one as "must be a valid integer".
- **A working create**: `POST /organizations/<org>/workflows/` with `triggers: {logicType: "any-short", conditions: [{type: "first_seen_event", comparison: true, conditionResult: true}, …regression_event, reappeared_event]}`, `actionFilters: [{logicType: "any-short", conditions: [], actions: [{type: "email", integrationId: null, data: {}, config: {targetType: "user", targetIdentifier: "<userId>"}, status: "active"}]}]`, `config: {frequency: 0}`, `detectorIds: ["<the monitor's detector>"]`, `enabled: true`; the detector's `workflowIds` shows the link afterwards. The project's default "Send a notification for high priority issues" workflow stays on the issue stream alone.

## sentry:diagnose hands untrusted error text to an agent that can write and run code with the caller's env (2026-11-06)

Flagged by an automated security review in the bench agent's session,
verified in `scripts/sentry-diagnose.ts` (v0.230.0), routed here for the
repo's agent to fix; the bench does not edit app pipelines.

- **The chain:** the prompt embeds the Sentry issue title and breadcrumb
  messages, which anyone who can trigger an error on the public site
  can influence. The agent's allowlist has no open Bash, but it has
  Write/Edit plus `Bash(bun run test:*)`, and writing a test file then
  running the test suite IS arbitrary code execution. `callAgent` and
  the gates spread `{ ...process.env }`, so a run launched under
  `bunx varlock run` hands that code the resolved secrets, before any
  human sees the PR.
- **Cheapest fix first:** pass a minimal env to the agent and the gates
  (PATH, HOME, the Claude credential; never the varlock secrets) instead
  of spreading `process.env` — this cuts the exfiltration payload even
  if injection succeeds. Stronger: run diagnosis unattended with
  Read/Glob/Grep only, and let a human apply and gate fixes; or keep
  Write+test but inside a no-egress sandbox.
- Until one of those lands, treat `sentry:diagnose` as a command Kevin
  runs attended, not a schedule.
- **Landed the same day:** the agent and the gates get an allowlisted
  environment (never the varlock secrets), and `--mode diagnose`, the
  default and what the schedule runs, gives the agent read-only tools and
  takes its change as a proposed diff in the record; `--mode fix` (edit,
  gate, pull request) is attended. The filesystem (the main checkout's
  `.env.local`, `~/.claude`, `~/.config/gh`) stays in reach of agent-run
  code in fix mode; a sandbox is the remaining step (docs/security.md
  "Sentry triage").

## `@barmark/musicxml` exports nothing for a chart that plays with an error, and goes one way only (2026-11-04)

Found adding "Chart as MusicXML" (`src/lib/utils/chartMusicXml.ts`,
`GET /api/songs/[id]/chart.musicxml`, the charts zip) with
`@barmark/musicxml` 0.4.0.

- **Stricter than playback.** `parseChart` drops a bar line with an error
  and plays the rest (the entry below), so `barmarkChartPlays` says yes to
  `| C | Hb |\n| F |`; `exportMusicXml` on the same text answers
  `{ ok: false, diagnostics }` and no XML, because any error diagnostic
  refuses the export. So a song whose chart plays can still have no
  MusicXML: the route answers a 404 naming what to fix, and the zip leaves
  the `.musicxml` out while keeping `.chart.md` and the PDF. Check the
  export's `ok`, never `bars.length`, before promising a file.
- **No bars, no file.** A chart without bar lines (`Dm7 | Dm7 | Ebm7`)
  is "the chart has no bars to export"; `barmarkChartPlays` catches it
  first.
- **Export only.** The README lists MusicXML import as "not yet", so a
  MusicXML score still cannot become a chart (audit item 6 in
  docs/barmark-integration-audit.md waits on).
- `title` in the options only names a chart with no `# Title` line; a
  chart with one keeps its own.

## barmark drops a whole bar line for one error, keeps the written numbers after it, and takes directions all or nothing (2026-11-03)

Probed for audit item 5 (the AI's score reads as barmark, barmark 0.12.0)
and worth knowing before a reader or converter leans on `parseChart`:

- **One bad chord removes its whole line from play.** `| F | C | Xq7 |`
  then `| Bb | F |` plays two bars, and Bb is written bar 4: the dropped
  line's pipes still count (grammar A.7). A read with one error aligns
  short with no warning from the bars themselves, so the read editor
  lists barmark's errors with their lines (`utils/chartReadIssues.ts`),
  and `barmarkChartPlays` accepts a text with errors as long as a bar
  plays.
- **Directions are all or nothing.** An unused `Segno`, `Coda`, `To Coda`
  or `Fine` is an error, and a valid `D.S.`/`D.C.` changes the play order.
  A mechanical conversion from a reader that played straight through
  (`chartBars`) can therefore never keep a direction as a cell and still
  play the same bars: `chartReadToBarmark` kept them as quoted words (the
  converter found nothing to convert on any stage and was removed).
- **`|:` must start a bar line and a repeat stays inside its section:**
  `| @A |: D |` is an error (write `|: @A | D |`), and a `|:` … `:|` that
  crosses a `##` heading gives two errors. The read prompt says so.
- **A `part:` line is plain text in 0.12.0** although grammar 7.3 calls it
  a directive; since 0.13.0 (the same day) it is the directive, read
  case-insensitively (`Part: Electric Guitar 1 (3 parts)` names the part,
  parentheses and commas allowed, once and before the first bar), and the
  renderer 0.10.0 leads its header with it. `Title:`, `Part:` and `Note:`
  prose lines parse with no diagnostic, and a mid-chart
  `key:`/`time:`/`tempo:` line applies from the next bar on.
- **barmark never scans prose**, so a chart whose tempo is only "120 bpm"
  in a header line has no `bar.tempo`; `chartStatedValues` tries the
  directives first and falls back to the prose reader for a value the
  directives leave out.

## barmark reads `Cadd9` and `C(9)` but not `C(add9)`, and a heading with no bars is a replay (2026-11-02)

**Update, barmark 0.8.0 (the same day):** `(addN)` reads as an alias of `(N)` (issue #62) and the empty heading gets a message that says how to fix it (#63), so the export's rewrite is gone again; the finding stays as the record of why `printChart` must be checked with `parseChart` first. Two things the chord player's chart export (`utils/progressionChart.ts`) ran into with `barmark` 0.7.0. The player's minor add-nine labels are spelled `Am(add9)` (the `(add9)` suffix in `constants/chordStyles.ts`); barmark's chord grammar takes a parenthesis as the tone it adds, so `(add9)` fails with `"" is not a tone a parenthesis can add`, while `Aadd9` and `A(9)` both read and print as `A(9)`. `printChart` leaves a line with an error exactly as written, so the failure would have shipped silently in the file: the export rewrites `(addN)` to `addN` before printing, and its test parses every label in the player's vocabulary and asserts zero diagnostics. And a `## Name` heading with no bars under it is not an empty section but a replay of the earlier section of that name (grammar section 6), which errors when there is none, so an empty pad prints the directive line alone. Both worth an issue on barmark (the alias table could accept `(addN)`, as it accepts `C+` and `C°`).

## The Vercel CLI waits for a deployment itself: `vercel inspect <url> --wait`, not a curl loop (2026-11-02)

After a push to `main` the release step waited for production with a `curl … | grep` loop over `time.sleep(15)`, four minutes for v0.207.0, until Kevin asked for a better way. The CLI (59.16.0) has one: the Git integration creates the deployment within seconds of the push, so `vercel ls --prod` lists it as the first row at once (stdout is the URLs alone, one per line; the project and team lines go to stderr), and `vercel inspect <url> --wait --timeout 5m` blocks until that deployment is Ready and then prints its status and aliases. Passing the alias (`www.stemshovel.com`) instead would resolve to the deployment _currently_ behind it, the old one, which is already Ready, so the wait would return at once; it has to be the new deployment's own URL. The same works for a staging push without `--prod`. The release skill (`.claude/skills/release/SKILL.md`) carries the step.

## Oxfmt reflows inline CSS in `src/app.html`; `<!-- prettier-ignore -->` keeps a literal rule intact (2026-11-01)

`src/app.html` carries barmark's `@font-face` rule in a `<style data-barmark-font>`, and a test asserts the literal equals `fontFaceCss("/fonts/barmark/Edwin-Roman.otf")` so it cannot drift from the package. `bun run format` (Oxfmt) formats the HTML's embedded CSS too, expanding the one-line rule onto several lines with spaces, which broke the exact match. Oxfmt honors `<!-- prettier-ignore -->` on the line before the element, so the style tag keeps the package's output byte for byte. A single UK spelling pass (`bun run spell:us`) also rewrites every doc under docs/, including a brief another agent committed; the gate requires it, so the committed copy gets American spellings.

## The Vite dev server keeps serving a dependency's old version after `bun add` until it restarts (2026-11-01)

After upgrading `@barmark/render` 0.1.0 → 0.3.0 the running dev server's song pages still drew the old renderer's output (no `theme` attribute on the element) while the tests, which start their own Vite, used the new one. Vite externalizes `node_modules` packages for SSR and loads them through Node's own module loader, whose ESM cache never reloads a module, so a server-side dependency changes only on a restart (`systemctl --user restart stem-shovel-dev`, 4 s); client-side packages go through the dep optimizer, which does notice the lockfile. Check an upgraded server dependency's effect after a restart, not before, and never restart while a browser test runs.

## A native form reset writes each input's reset value back into its `bind:value` a microtask later (2026-11-01)

Svelte 5 (5.57) listens for `reset` on the document (capture) and, one microtask on, runs every bound control's reset handler, which assigns the input's `defaultValue` to the bound state (`bindings/input.js`, `is_reset ? input.defaultValue : input.value`). So state set synchronously right after `form.reset()` is overwritten: `SongDetails.reset()` ran `clearForm` (which resets the element, since 2026-10-30) and then set `startAtEntry = startAtText`, and the Start of bar 1 and End fields opened blank for a song that had them. The fix is to make the reset value right: `defaultValue={savedText}` on the bound input (Svelte's `defaultValue` attribute), so the reset lands on the saved text and `reset()` agrees with it. A bound input in a form that gets reset needs a `defaultValue` whenever its state is seeded from data, or its seed survives only until the next microtask.

## A remote form's hidden input renders the value it is given and ignores `field.set`; enhance captures the data before its callback (2026-11-01)

Kevin set Start of bar 1 to 0:02.1 on production, saw "Song settings saved" and an empty field. Two SvelteKit (3.1) remote-form facts together: `fields.x.as("hidden", value)` returns `{ type: "hidden", value }` with that argument literally (`form-utils.js`, the submit/hidden branch), unlike text inputs whose `value` is a getter over the field's state, so `fields.x.set(...)` never changes what a hidden input submits; and `enhance`'s `handle_submit` builds `new FormData(form, submitter)` when the submit event fires and hands the callback a `submit()` closed over it, so anything set in the callback is too late anyway. The Details tab had done both, since the hidden-field design (204de925), and every save had cleared the markers. A hidden field's value must be a reactive expression of the state it carries (`details.positionValue(entry)`); the callback is the place to refuse, not to fill. The unit test on `fields.startAt.value()` passed throughout, because the field store did update; only a browser test sees the request body (Playwright `page.on("request")`, `postData()`).

## Svelte's `{@html}` leaves a declarative shadow root inert; parse it again with `setHTMLUnsafe` (2026-10-31)

`@barmark/render` draws a chart as `<barmark-chart><template shadowrootmode="open">…</template></barmark-chart>`. In the page's own HTML the browser attaches the shadow root while parsing, and Svelte's hydration keeps those nodes. But `{@html}` inserts new content through a `<template>`'s innerHTML, and by specification innerHTML (and `DOMParser`) never attaches declarative shadow roots, so after a save or a version switch the chart arrived as an inert template: nothing visible. `ChartHtml.svelte` wraps the block in `{#key html}` and an `{@attach}` that, after `tick()`, calls `node.setHTMLUnsafe(html)` when the `barmark-chart` inside has no `shadowRoot`. The key matters: the re-parse replaces the block's nodes (its anchor comments included), which is harmless only when the block never updates in place. jsdom has no `setHTMLUnsafe`, so the component guards for it and the test stubs it on the prototype. Also: browsers ignore `@font-face` inside a shadow root (the renderer's own element appends its rule to `document.head`), so the Edwin font is registered on the document by a UnoCSS preflight, with the file under `static/fonts/barmark`, not through the renderer's `fontUrl` option.

## Oxfmt reformats chart texts kept as `.md`, and breaks them (2026-10-31)

The chart fixtures (`tests/fixtures/charts/**`) and the chart migration's output (`scripts/chart-migration/**`) are markdown files only by extension: `bun run format` rewrote a converted Interbellum, turning its `* ask Karl…` footnote into a list item and folding the `** the second verse…` line into it, and collapsed the double spaces inside bar lines of two legacy fixtures. Both folders are in `fmt.ignorePatterns` (vite.config.ts) now, and the migration's output folder is gitignored (the band's charts). A fixture restored byte-exact from the `String.raw` constants in `chordChartBars.idiom.test.ts` is the reference; the formatter's version parsed the same, by luck.

## barmark reads the bench's charts to zero errors only with its own directives (2026-10-31)

The three barmark-dialect charts the bench transcribed open with `key: F#maj 4/4 132 bpm`, which `barmark` 0.2.0 reads as an error on line 1 (a directive is `key: F#, time: 4/4, tempo: 132`; `F#maj` and `Emin` are not key values, `F#`/`Em` or a mode word are), so their tempo, meter and key go unread and the app supplies the song's. The bench's "zero warnings" claim is about the bar lines, not the header. The app's five stored charts in the earlier notation parse to zero bars with no diagnostic at all (filed as barmark#1), which is why `chartBarsOfMarkdown` and `renderChartHtml` fall back to the old parser and to markdown on zero bars rather than on an error.

## SvelteKit remote forms refuse a field they did not make: `form_field_unbound` (2026-10-28)

A plain `<input type="hidden" name="venueId">` inside a remote `form` (the venue picker's, posted with the New show form) made the submit throw `SvelteKit error: form_field_unbound: Form contained a field that wasn't created with form.fields.as(...)` in the browser, and the page showed its 500 error view without any request reaching the server. Every field a remote form posts has to come from `form.fields.<name>.as(type, value)`, hidden ones included (`<input {...form.fields.venueId.as("hidden", venueId)} />`, re-evaluated as the state changes), so a reusable picker component leaves the hidden field to the form that owns it. Surfaced by the events browser test; the dev server log was silent, the Playwright trace's console had the error.

## Vite watches Playwright's output folder and reloads the page under test (2026-10-28)

Playwright's `outputDir` (`.screenshots/e2e`) is inside the project, and when a test fails it writes the trace's resource files (`.playwright-artifacts-*/traces/resources/*.html`) there; the dev server saw new `.html` files and triggered a full page reload (`[vite+] (client) page reload .screenshots/e2e/...` in the journal, `hmr_reload_after_error` in the browser console), so a failure in one test could disturb the next. `server.watch.ignored: ["**/.screenshots/**"]` in vite.config.ts stops it.

## Playwright: `setInputFiles` right after `page.reload()` lands before hydration (2026-10-28)

The events spec reloaded the page, asserted a server-rendered input's
value (which passes on the SSR HTML at once) and then called
`setInputFiles` on a hidden `<input type="file">`. The `change` event
fired on an element whose Svelte handler was not attached yet, so nothing
happened and the test waited 30 s for "Poster uploaded"; the same steps
by hand worked every time. `page.reload()` resolves on `load`, before
SvelteKit hydrates. Reload (and `goto`) with `{ waitUntil: "networkidle" }`
before interacting with anything that needs a handler, as the other specs
already do for navigation.

## Vercel function /tmp is ~500 MB; ffmpeg-static's https input segfaults, so big sources go through stdin (2026-10-28, v0.195.0)

A 650 MB FLAC session recording never got its MP3: `downloadToFile`
(src/lib/server/effect/blobIo.ts) failed with `ENOSPC: no space left on
device, write`, because a Vercel function's `/tmp` holds about 500 MB, and
the row failed again on every hourly retry. ffmpeg-static (johnvansickle
7.0.2) lists `https` in `ffmpeg -protocols`, but `ffmpeg -i https://….flac`
segfaults at once (exit 139) on the VM, by the Blob URL and by the raw IP
(so TLS, not DNS), with or without `-reconnect`; `curl … | ffmpeg -i
pipe:0` works. So `transcodeToMp3` (src/lib/server/transcode.ts) pipes a
source over `SOURCE_DISK_BUDGET_BYTES` (256 MB, the claim's `sizeBytes`)
from `BlobStore.read` into ffmpeg's stdin (`Ffmpeg.run`'s `input`), once
per pass (stats, loudness, encode); only the MP3 touches the disk.

What a pipe changes, tried with the bundled binary: a FLAC still prints
its `Duration:` (STREAMINFO carries the sample count), attached picture
and all; a WAV prints `Duration: N/A, bitrate: 3072 kb/s`, so its length
comes from the size over the bitrate (`ffmpegBitrateDuration`); an MP4
with its `moov` at the end cannot be read from a pipe and ffmpeg
**exits 0 with an empty MP3** unless `-xerror` is given (the streamed
encode passes it). When ffmpeg stops reading early (`-t`, a probe) the
write side gets `EPIPE`, which is not a failure; a source that breaks
mid-file ends ffmpeg's input cleanly too, so `Ffmpeg.run` fails the run
on the input's own error even when ffmpeg exits 0.

## varlock falls back to the default environment's values when the chosen one has none (2026-10-26)

`.env.schema` keys the 1Password environment on `APP_ENV`
(`@currentEnv=$APP_ENV`). On a machine whose vault holds no values for an
environment, `APP_ENV=production bunx varlock run -- …` resolves every
secret from the environment it does have, silently: on the exe.dev VM,
`TURSO_DATABASE_URL` under `APP_ENV=production` is the **dev** database's
host, so `bun run db:status`, a row count or a column check "against
production" there describes dev. Print the host first
(`new URL(process.env.TURSO_DATABASE_URL.replace(/^libsql:/, "https:")).hostname`)
before believing any stage-specific run, and treat production checks as
Kevin's machine's alone. Lesson from v0.171.0, shipped on a migration
check that had read dev.

## ffmpeg: ten `astats` outputs cost 70 s on a 45-minute file, ten `volumedetect` sinks 7 s (2026-10-26)

Measuring a recording's level per octave band (the Auto EQ, `asplit` into
ten `bandpass` branches) with `astats` on each branch mapped to `-f null`
took 70 s on a 45-minute MP3, 42 s folded to mono, 34 s with each branch
ending in `anullsink` instead of a mapped output. The same graph with
`volumedetect` on each branch takes 7 s, of which 3 s is the decode.
`volumedetect`'s `mean_volume` is the branch's RMS in dBFS like the
`RMS level dB` of `astats`, rounded to 0.1 dB and about 3 dB offset, the same for
every band, which a fit that aligns curves does not notice. ffmpeg prints
the `Parsed_volumedetect_N` summaries last to first and a first set of
empty instances (`n_samples: 0`) before the real ones, so the parser
sorts by N and lets a later line replace an earlier one. From the
spectrum job.

## ffmpeg's `loudnorm` and `adeclip` are too slow for a long set in a 300 s function (2026-10-26)

Timed on a 45-minute stereo file on one core of the VM (ffmpeg's audio
filters run single-threaded): `loudnorm` measurement 72 s, `loudnorm`
apply with the MP3 encode 82 s, `adeclip` at its defaults ~110 s on top of
the encode, a plain 192 kbps MP3 encode 24 s, `ebur128=peak=true` 12 s,
`astats` under a second. The first leveling chain (declip in both
loudnorm passes) ran a clipped show past Vercel's 300 s and the page
retried it every fifteen minutes with the same result. `loudnorm`
resamples to 192 kHz internally for its true-peak work, which is where
its cost goes; `ebur128` measures the same integrated loudness and true
peak for a sixth of it, and a linear `volume` plus `alimiter` apply pass
costs nothing over the encode. `adeclip=window=30:overlap=50:arorder=4`
costs ~4 s and repairs a clipped file as well as the defaults (no flat
samples left, peaks rebuilt within 0.2 dB): the cost is in the
autoregressive model per window, so a shorter window, less overlap and a
lower order are the levers. `adeclip=overlap=25` is rejected outright
(the minimum is 50). Lesson from the first leveled shows.

## ffmpeg `loudnorm` is two passes, prints its measurement as JSON on stderr, and decodes at ~30× (2026-10-26)

EBU R128 leveling with `loudnorm` needs a first pass over the whole file
(`loudnorm=I=…:TP=…:LRA=…:print_format=json -f null -`), whose numbers
(`input_i`, `input_tp`, `input_lra`, `input_thresh`, `target_offset`)
arrive as strings in a JSON block on stderr after the progress line, and
a second pass that passes them back as `measured_*` and `offset` with
`linear=true` for one gain across the file (it falls back to its dynamic
mode by itself when the true peak forbids). A silent or very short input
prints `-inf`, which the parser must refuse. Each pass runs at about
56× real time alone and the encode with `adeclip` and `loudnorm` at
about 32× on one core of the VM (ffmpeg-static 7.x), so an hour-long set
needs more than a 300 s function allows: the session render levels only
sets up to 45 minutes and limits the rest. `adeclip` reports
"Detected clips in N of M samples" on stderr, handy when checking that
it did anything. Lesson from leveling the session recordings.

## A libsql connect timeout looks like a missing table to a bare `catch` (2026-10-26)

During Turso's us-east-1 "Elevated timeouts" incident, `bun run db:status`
printed "no __drizzle_migrations table: nothing applied yet" for databases
with a hundred migrations applied: its `try { select … } catch { … }`
treated every failure as the table's absence, and the failure was
`ConnectTimeoutError` (undici, 10 s) from the libsql client. The same
incident put a 500 on the production Sessions page and the Idea Recorder's
data load at the 300 s function limit. Lesson: a catch around a probe
query must read the error (`/no such table/`) before declaring an empty
database, and a release check that runs on it must not be trusted while
the provider's status page shows the region degraded
(https://status.turso.tech).

## adapter-vercel bundles routes by `config`, and a cron warms one function only (2026-10-26)

`@sveltejs/adapter-vercel` groups routes into functions by their exported
`config` (JSON-equal configs share one). Every route with
`maxDuration: 300` (the Idea Recorder, the project and song pages, the
ready/mix endpoints) was therefore a second function beside the default
one, and the `/api/warm` cron warmed only the default: a signed-out request
to `/idea-recorder` (a redirect, nothing else) took 3.4 s cold and 0.1 s
warm. `readlink -f .vercel/output/functions/<route>.func` shows the group
(`![-]/0.func`, `![-]/1.func`, …). The fix is a warm route per function:
`/api/warm/long` declares the same config and so lands in the second one,
and a test asserts the configs stay equal. Lesson from the Idea Recorder's
slow opens in production.

## A script cannot post to the jobs function: the firewall's bot protection answers 429 from outside the site (2026-10-26)

- **What happened.** `bun run db:left-only -- --apply --origin https://www.stemshovel.com`, run from Kevin's Mac, cleared the left-only renditions' status and then posted `{kind, ids}` to `/api/jobs` with the jobs bearer token, as `scheduleJob` does from inside the app. Production answered 429: Vercel's managed bot protection (challenge mode) challenges a request from a non-browser client (Bun's `fetch`), and a client that cannot run the challenge gets the 429, before the route ever sees the token. The app's own dispatch from the page function reaches the jobs function; the static-file fetch from inside the function noted in docs/environment.md does not, so what the firewall lets through is not simply "from Vercel". The script threw on the first table and left the others unmeasured until a second run.
- **The lesson.** A maintenance script run from a laptop cannot drive the jobs function; it can only change the rows. So every kind of background work needs a **page-load backstop** that schedules whatever the rows say is owed (`stemsWantingPlayback` and its wrappers: a song's page for stems, demos and mixes, the Idea Recorder for takes, and now the sessions page for session recordings, `sessionsWantingPlayback`), and a script that clears a status says which page to open. The script no longer throws on a failed post: it records the kind, carries on, and names the page at the end.

- **The fault.** The session recorder feeds `inputSources`' output (a `MediaStreamAudioSourceNode` of the microphone, one channel on an iPhone) through a gain and a high-pass into `createMediaStreamDestination()` (channelCount 2, "explicit", "speakers"), which a `MediaRecorder` writes. By the spec the destination up-mixes mono to L=R; on Kevin's iPhone the file came out stereo with the right channel silent, so every player played it on the left. The Idea Recorder's microphone mode, which hands the raw `getUserMedia` stream (`channelCount: {ideal: 1}`) to the recorder with no graph between, was fine, and so were the Studio and the looper, whose capture worklets copy `input[0]` into a missing `input[1]` themselves.
- **The fix is a worklet, not a channel setting.** A `GainNode` with `channelCount: 2, channelCountMode: "explicit"` before the destination would lean on the same up-mix. `static/worklets/stereo-fill.js` writes the left channel to both outputs until the right has carried a non-zero sample, then passes the right: a mono input and a two-channel one whose right is digital silence both land on both sides, and a stereo interface (whose right input has a noise floor) opens the right in its first block. Whether iOS hands the graph one channel or two with a silent second was not established (the fill covers both); `MediaTrackSettings.channelCount` is not something to rely on in Safari.
- **Mending the files already made.** Decoding an hour's recording in the browser to check its channels is out of the question (1.4 GB of Float32), but ffmpeg's `astats=measure_overall=none:measure_perchannel=Peak_level` over the file prints `Peak level dB: -inf` for a digitally silent channel in one streaming pass (the same cost as the silencedetect pass takes already get), and `pan=mono|c0=c0` renders the left alone as a mono MP3. The rendition is mended, the source kept (`transcode.ts` `leftOnly`, `utils/silentRightChannel.ts`, `scripts/left-only-renditions.ts`).

## Effect 4 in practice: the names that differ from v3, and the traps (2026-10-25)

From the pilot in `src/lib/server/mix.ts` and `src/lib/server/effect/` (docs/effect-adoption.md; `effect@4.0.6`, deep imports from `effect/Effect`, `effect/Layer`, …). Model knowledge of Effect leans v3; the installed `node_modules/effect/dist/*.d.ts` is the reference.

- **Names.** `Context.Service` declares a service (not `Context.Tag`); `Effect.catch` (not `catchAll`) and `Effect.void` are exported as `catch_`/`void_` aliases, so `grep "export declare const catch"` finds nothing; `Effect.callback((resume, signal?) => …)` is the callback constructor (no `Effect.async`), and the register function's returned Effect is the interrupt cleanup; the abort `signal` is only passed when the function's `.length >= 2`, which a wrapper breaks. `Effect.retry(self, { schedule, times, while })` is one options object; `Schedule.jittered(Schedule.exponential(base))` exists, `Schedule.both`/`intersect` do not. `Either` is `Result`. `Cause` has `.reasons` (not v3's tree), `Exit.Success` has `.value`.
- **The timeout error** is `Cause.TimeoutError`, an interface with `_tag: "TimeoutError"`, not a class: match it with `Cause.isTimeoutError` or on `_tag`.
- **`Data.TaggedError` and `message`.** A `get message()` accessor clashes with `Error`'s own property (TS2611). What works: a constructor that calls `super(args)` and then assigns `this.message`. The base passes only `args.message` to `Error`.
- **`Effect.tryPromise({ try: (signal) => … })`** aborts the signal on interrupt: pass it to `pipeline(…, { signal })` and a sibling's failure stops the stream.
- **`runPromise` rejects with `Cause.squash(cause)`**: a tagged error arrives as the same instance (`_tag`, `message`), a defect as the defect. So an edge function needs no `catchCause` to hand a throw to Sentry.
- **Interruption counts as `Exit.isFailure`** in an `acquireRelease` release, so a release guarded on failure also runs on a timeout. Wanted here (the claim is released), worth knowing elsewhere.
- **Cost measured.** Bundled into the jobs function (`ssr.noExternal`), the mix chunk is 298 kB before minifying (Effect ships its JSDoc), 70 kB minified, 24 kB minified+gzip including mix.ts, against the 7 kB minimal / 18 kB typical figures from a Rollup measurement. Vercel's tracer still copies a 16 kB `node_modules/effect` (package.json and `ai-docs/`, no dist) into every function. `node_modules/effect` is 58 MB on disk.
- **A retry's `while` predicate decides what "transient" means.** The first draft retried every thrown read, including the blob module's own refusal of a URL outside our stores; a status of 5xx, a `TypeError` (undici's "fetch failed") or a system error with a string `code` is the rule now.
- **`@vercel/nft` evaluates path expressions as globs.** `mkdtemp(join(tmpdir(), prefix))` with a dynamic `prefix` made the adapter's file tracer glob all of /tmp and fail the build with ENXIO on `/tmp/.X11-unix/X98`. It reads path expressions anywhere, not only inside `fs` calls. Hiding `tmpdir()` behind a local function (`tmpBase()` in `src/lib/server/effect/resources.ts`) stops the static evaluation.
- **ffmpeg's probe line can sit far from the end of stderr**, so a probe keeps 64 kB (`stderrTail`) where a failure keeps 2 kB.
- **`Context.Reference(key, { defaultValue })` has requirement type `never`**: `yield* JobTuning` adds nothing to `R`, and a test overrides it with `Effect.provideService(JobTuning, …)`. `Effect.catchIf(Cause.isTimeoutError, …)` folds a timeout into a domain error so the channel stays one type; `Effect.timeout` inside `Effect.retry` gives each attempt its own clock; `Effect.flip` is the short way to assert on the error value.
- **Test seams.** `vi.mock("varlock/env", () => ({ ENV: hoisted }))` lets a test change env values per case. Running `oxfmt` directly ignores the repo config; use `bunx vp check --fix <file>` or `bun run format`.
- **A `vi.mock` factory must list every export the module reads at load time.** The jobs table (`src/routes/api/jobs/runners.ts`) reads all thirteen runners when it loads, where the old `switch` read one per call, so the route test's transcode mock had to name them all or the module failed to import.
- **`Effect.ignore(effect, { log: true })`** keeps a "could not record the failure" log; **`Effect.onError`** fires on interruption as well as failure; **`Effect.catch`** catches typed errors only, so a defect ends the run (which is why database calls go through `Db.call`, turning throws into `DbError`). A plain `message` field in `Data.TaggedError`'s props works; only a getter clashes.
- **Clocks in tests.** `Clock.currentTimeMillis` follows Vitest's faked `Date` (`vi.setSystemTime` moves a budget), while `Effect.timeout` uses the real `setTimeout` and still fires under `toFake: ["Date"]`.
- **Resend's client takes no abort signal**, so an `Effect.timeout` around a send stops the wait, not the send: a late arrival after the mark was cleared is a duplicate. The digest marks first and clears on failure, accepting that.
- **Fallow counts a rewritten function as new**, and with no coverage file estimates CRAP above its threshold from cyclomatic 10 up, so a function rewritten inside Effect has to come in under that or be split (`transcodeToMp3`, `ensureSongNotes` were).

## A fixed notification stack hides under an open popover; the stack as a manual popover, re-shown on each notice (2026-11-08)

From Kevin's report that "Save as chart" in the song settings gave no feedback: the notification did fire, under the settings popover. `popover="auto"` elements render in the browser's top layer, above every `position: fixed; z-index` element whatever its z-index, so a toast stack fixed to a corner is invisible while any popover is open. The fix in `components/Notifications.svelte`: the stack is itself a `popover="manual"` element, shown on mount and hidden-then-shown whenever the list changes, which moves it to the top of the top layer (the top layer is ordered by show time, not z-index); showing a manual popover closes no auto popover. Gotchas: the UA stylesheet for `[popover]` sets `position: fixed; inset: 0; margin: auto; width/height: fit-content; border; padding; background; color; overflow: auto`, all of which need undoing with utilities (`m-0 top-auto h-auto w-auto border-0 p-0 bg-transparent overflow-visible`), and `:popover-open` display is `block`, so the stack's `flex` has to win while a closed one stays hidden (`[&[popover]:not(:popover-open)]:hidden`). jsdom (30) applies `[popover]:not(:popover-open) { display: none }` but cannot open a popover, so a `popover` attribute in the markup hides the stack in component tests: set it in the `{@attach}` only when `showPopover` exists, and the div stays a plain fixed one without the API.

## Fallow's `$effect` findings in Svelte files land on the wrong line (2026-10-25)

From turning the `svelte-effect-last-resort` rule pack rule into a gate (fallow 3.34.1, `bunx fallow audit`):

- **A `banned-call` finding for `$effect` in a `.svelte` file is reported one line above the call** (ComboBox.svelte:93 for a call on 94, and so on across ten files), 28 lines above in one file (DemoRecorder.svelte:224 for a call on 252), and **only the first call in each file is reported** (12 findings for 26 calls in 13 files). Not a UTF-8 offset: a file with no non-ASCII text is off by one too. So `// fallow-ignore-next-line policy-violation:stem-shovel-house-rules/svelte-effect-last-resort` directly above a call never matches ("stale suppression: no issue found on the next line"), while one placed a line too high, above a prose comment, did match by accident; three of the repo's suppressions had been placed that way.
- **The consequence:** the rule cannot carry a per-site rationale and cannot gate. The rationale is our own `// why $effect: <which side effect>` comment, read by `src/lib/utils/effectCallSites.ts` (its test gates `bun run test`; `bun run audit:effects` lists the sites), and the Fallow rule stays at `warn` as a reminder. Worth a report to fallow-rs/fallow with the ComboBox and DemoRecorder cases; revisit when a release fixes it.
- **Also seen:** `fallow audit` counts a new suppression comment as an `added-suppression [warn]` finding, and a file-level `fallow-ignore-file` form exists beside `-next-line`.

## Swamp, the Swamp Club automation CLI, in a bun project (2026-10-25)

From putting the indexability audit and the smoke test behind `swamp workflow run site-audit` (extensions/behaviors/site_audit.ts, docs/security.md "Through Swamp"):

- **Every command but login and help needs a swamp-club.com credential**, and `swamp auth login` picks the browser/device flow only on a TTY: under Claude Code's `!` runner (no terminal) it demands a username and password, and under `script -qfc` it prints a device code and polls. A collective API key with its signin token (`SWAMP_API_KEY`, `SWAMP_SIGNIN_TOKEN`) is the non-interactive way; here they live in the dev 1Password environment and every swamp command runs as `bunx varlock run -- swamp …`. The auto-mode classifier refused to run the installer (`curl … | sh`); Kevin ran it.
- **`swamp repo init` prepends a managed section to CLAUDE.md** (rules that redefine "workflow" as a swamp workflow and discourage `command/shell` for wrapping CLI tools), appends a managed block to `.gitignore` (`.swamp/`, `.swamp-sources.yaml`, Claude's local settings files) and copies its skills to `~/.claude/skills/swamp*`, not the repo's. It also creates a `local_encryption` vault under `vaults/` with its key in `.swamp/secrets/` (ignored).
- **Behavior and workflow YAML must come from `swamp behavior create` / `swamp workflow create --json`**: swamp assigns the ids. Definitions land in `models/<type>/<name>.yaml` (`models/@kevin/site-audit/`), workflows in `workflows/workflow-<name>.yaml`. A `command/shell` definition is "ad-hoc only"; wrapping the repo's scripts went in an extension behavior type (Deno TypeScript with `npm:zod@4`, `Deno.Command("bun", …)`, `context.repoDir` as cwd) that writes typed resources (`context.writeResource`) and a file (`context.createFileWriter(...).writeText`).
- **Two steps against one definition take turns on its lock** (48 s of waiting in a 55 s run); a fan-out method that runs both scripts under one `Promise.all` is what swamp's own rules ask for. An `assert` step's `expr` is raw CEL, not `${{ … }}` (validate says so); a `message` may interpolate, but a `${{ "Label: " + … }}` holds `: ` and must be quoted in YAML. `data.latest("site-" + inputs.stage, "seo")` concatenates fine; the second argument is the data (instance) name the behavior wrote, not the spec.
- **The repo's tooling has to leave `extensions/` alone**: Oxlint's type-aware pass reports `Cannot find name 'Deno'` (vite.config.ts `lint.ignorePatterns`), Fallow would chase the `npm:` import (`.fallowrc.json` ignorePatterns), and tsconfig does not include it. `~/.swamp/deno/deno check <file>` is the type check (the path comes from `swamp doctor extensions --json`). Oxfmt formats the YAML swamp wrote (quotes become double); swamp reads it back fine.

## AI features

### stem-bench Study 34b: declared priors are not enough (2026-11-09, reg b8c1bf3, results e58f9f0 + a394aa2)

**S34b-G1 FAIL, S34b-G2 FAIL: all five Study 34 confidently-wrong slots stay confidently wrong with the TRUE tempo and meter declared** ($0.408 of the $2 fence, 1,465 cells). The pipeline fails twice on non-modern material:

- **Comb drift**: st-louis and livery settled 7.2% and 8.9% off their declared tempos (unevenly cut 78s; bar counts off 4 and 10) — the comb stage, before the drafter.
- **Starved transcription**: dippermouth, the hymn and the waltz landed their declared grids TO THE BAR (114/114, 76, 149 — form expectations exactly) and still drafted 66% / 17–31% / 6–8% roots: Basic Pitch yields 1.3–2.2 notes per bar on acoustic-era audio vs 10+ on everything modern. The drafts look confident (unknownShare 0.000 on dippermouth, peak 0.36) — `GENERATED_MAX_UNKNOWN_SHARE` 0.5 catches none, and draftBars = gridN − 1 on all eight so the bar-count hold is blind.
- **Pre-model signals flag all five (exploratory)**: grid-off-declared > 4% (comb mode) + a notes-per-bar floor (≤2.2 wrong vs ≥10 good so far). The refusal the drafter needs lives upstream of the draft, in signals the app already computes.
- **Part A (what detection knew)**: tempo confidence separates wrong from right at ~0.84 (2/12 errors, both the safe direction). The ladder rungs carry the truth for only 3 of 7 wrong tempos — hymn, waltz, 4:3 are on NO rung, so re-rung-picking cannot rescue; a confidence refusal could (worth its own registered study). Key confidence does NOT separate (waltz: A minor at confidence 1.000); meter confidence separates nothing.
- **S34b-G3**: declaring the key is real but insufficient (st-louis roots 3→19, hymn 13→23, waltz 7→9).
- **Part C**: `PICKUP_MAX_BAR_FRACTION` 0.5 made zero false pickup calls on ten recordings incl. livery's 3.3-beat late entrance; the corpus holds no true pickups so the catch rate stays unmeasured.
- For `@barmark/listen` (#17): `declared` stays required AND is not sufficient — a host should gate on the pre-model signals too. v0.255.0's detected-tempo hold is right but partial.

### stem-bench Study 34: the chartless draft outside MMKK (2026-11-09, reg 328f66b, results ba88e9c)

**S34-G1 FAIL, S34-G2 FAIL (0 of 8 good) — the public signed-out upload tool does not ship on this evidence.** Twelve rights-clear recordings (three JAAH-annotated PD 78s, two Badverbs, two MIDI-sheet slots, two Josh Woodward artist-charted songs, three class-only), 802 scored cells, $0.708 of the $5 fence.

- **The failure is the declared-input stage, not the drafter.** All five confidently-wrong slots trace to `analyse()` mis-detecting tempo, meter or key on acoustic-era or sparse-vocal material before the grid ran: the hymn quartet read 78.6 bpm C minor (truth ~105, Ab major, roots 0/16), the 3/4 waltz read 4/4 (roots 8%), dippermouth's grid sat at exactly half tempo (57 bars vs 114). On modern full-band recordings the priors held and drafts reached 86–89% sequence roots with 80–100% quality families — just under "good". The control reproduced its ceiling (eat 67/68 roots).
- **Section sensing survives grid failure**: livery placed 11/11 section boundaries while its harmony timeline was wrong. Structure and harmony fail independently.
- **The app's `draftChart` verdict, read against the classes**: the changed-bar-count hold would have SAVED all five confidently-wrong charts (the draft preserves the grid's bar count; the error is upstream of both numbers it compares). The one error-diagnostic hold that occurred (interbellum, the study's only refusal — on the clean DAW export) it would have held correctly. The unknown-share threshold could not be bounded this run (raw drafts not persisted; the bench runner now records rawDraft/barCountChanged/unknownShare every run).
- Truth instruments: chroma timeline fitting was built, validated against known Badverbs truth, and REJECTED pre-registration (33–74% label agreement; bench docs/VALIDATION-STUDY34-INSTRUMENTS.md); truth rests on JAAH beat annotations (contrast-gated transfer alignment), source-matching MIDIs of PD sheets (mechanical per-bar extraction), artist-published progressions (one graded transposition-invariantly after a refused calibration gate), and the band's charts.
- Phone input (deferred S34-G3): bench takes the degradation sweep as the registered core of the future study plus Kevin's re-amped captures as the real-capture anchor. Until then, warning on or declining phone-looking input matches the evidence.

### stem-bench Study 33: a stereo file drafts without stems (2026-11-09, reg 88fceeb, pilot 7181de8, matrix da9bacc)

Kevin's question — is a stereo file worth treating as two stems for the
chart draft? — answered on letter-lands with five transcription-input
arms sharing one grid, vote, placement and hint set (the grid half was
already settled: Studies 28-32 all ran on mono downmixes). Root scores
against the chart, frozen stems ref 72/76 = 94.7%:

- **The mono mix drafts AT the stems ceiling: 74/76 = 97.4%**, above
  the non-drum stem sum itself (72/76). Basic Pitch transcribes drums
  weakly (the mix yielded fewer notes than the stems sum) and the
  draft model reads through the bleed. A stereo upload with no stems
  can go straight into the pipeline as its mono downmix.
- **L/R as two pseudo-stems is not worth it** (S33-G2 PASS): 73/76,
  one bar under plain mono for twice the transcription. The corpus
  mixes correlate L/R at 0.83-0.90 with the side channel 10-13 dB
  down and the lows centered; each channel is a near-copy of the band.
- **Do not HPSS** (S33-G3 FAIL, published as found): the harmonic
  component cost two bars (72/76) - the median filter reads strummed
  attacks and vibrato as percussive. On clean synthetics it is
  perfect (99.6-99.7% chord-tone purity at every pan width), which is
  exactly the trap.
- **Mid/side was the best arm, 75/76 = 98.7%** - one bar above mono,
  inside the disclosed sampling noise (all five arms span three
  bars). The registered matrix (peaceful-dreams x the five arms)
  decided whether that edge was real - see below: it was not.

**Matrix (same day, peaceful-dreams, results da9bacc).** Everything
re-confirmed and the open question closed: stems sum 151/153 (the
frozen ref to the bar, again), mono mix 152/153 ABOVE it (twice now),
L/R split 152/153 - a tie with mono at double the transcription, so
S33-G2 passed on both songs and the question is final. **Mid/side
crashed to 146/153**, six bars under mono: the side channel's ~2,270
extra notes (cymbals, reverb, width) read as harmony in enough bars to
poison the draft. The pilot's one-bar edge was noise. HPSS tied mono
here (152/153) after costing two bars on letter: inconsistent per song
and never better - pure cost. Fence disclosure: the matrix spent
$0.68 against the registered $0.6 (arms B and C carry nearly double
the notes, so peaceful's drafts grew to ~38k tokens in each); found
after the run, published as spent.

Production reading for a chartless stereo upload, now final on both
songs measured: downmix to mono, same grid, same hints, same draft -
stems-ceiling quality. No channel splitting, no mid/side, no source
separation.

### Dated note on the end witness's abstain label (2026-11-08, stem-bench 97040ca)

Kevin corrected the published "every song ends in a ritardando" claim:
no corpus song slows at the end (Interbellum, which does, is not in the
corpus). The bench measured the endings and confirms: eat's last bars
are metronome-exact eighths (0.49-0.51 beat gaps), letter and mop end
in dense sub-beat fills, peaceful lands its final hit 0.03 beat from
the lattice, and every song rings 0.2-0.4 s past its last strong onset.
Your 31d note was even more right than stated: there is no ritardando
anywhere in the corpus, v1 and v2 both mislabel BUSY endings as
slowdowns. The end witness's decline stands with its reason corrected:
it cannot distinguish a busy ending from a tempo change. If a future
version wants the seat, the test is now sharper, since the corpus
endings are all on the click.

### stem-bench Studies 32 + 32b: the vote survives its adversarial corpus; the end witness is declined (2026-11-08)

The bench ran our Study 32 brief as registered (37 items: synthetic
correct bases, hostile starts, harmonic foolers, backbeat, 3/4 and 6/8,
and the four real songs re-cut), then 32b after fixing its own fixture
(a flux-invisible synthetic kick). Verdicts: the ship vote kept 6/6
correct bases, never decided a wrong class on any honest synthetic
(S32B-G2 PASS), moved a wrong backbeat base to the truth 5-0 and kept a
correct one 5-0, resolved pickup/silences/count-in correctly, and on
real re-cuts went 15 right / 4 undecided / 1 wrong. The one wrong names
a do-not-place rule the app should add: when time zero is off-lattice
AND the chord ratio is under 1.2 at once (a non-beat-aligned start,
e.g. a 0.3-beat pad), keep the declared grid or ask. Settled: w5
(crashes) moved a correct base three times, dead; w2 v2 (our fix,
implemented and tested by the bench) still abstains on all twelve
real-song reads and votes the last onset's class on synthetics, so the
end witness's weight-1 seat is declined. Re-drafts on 1.0-beat pads hit
reference parity (72/76, 152/153). Our registered stand-in for songs
five and six resolves: G1 passes for every shipping witness, G2 passes
on synthetics with one named real case. Full anatomy:
docs/bench-brief-study32-downbeat-adversarial-2026-11-08.md (bench
answer appended), stem-bench REPORT.md, results/study32{,b}.json.

- **Studies 31/31b/31c (stem-bench ad37988, ~$0.39): the witness vote
  works, harmonic rhythm alone is 4 of 4, and the chartless draft now
  reaches chart parity — after the witnesses exposed the bench's
  FOURTH ruler error.** Your brief's witnesses were registered with
  the accepted amendments and run three times under the correction
  rules. The arc: Study 31 failed every gate because three independent
  witnesses (time zero, harmonic rhythm margin 35, all 20 section
  boundaries) agreed with each other one beat before eat-all-the-
  clocks' registered truth — and they were right. Correction 4: eat's
  anchor is −0.085 s, not +0.415 s; the old value was a hint-fit made
  against the phantom-bars chart before Correction 2, with an
  instrument measured flat across two beats. Your A3 question is
  answered: NO pickup, NO pre-roll — the bar line is at time zero (the
  non-drum stems sound from the first sample), and the 'eat quarter-bar
  edge' in Studies 27/29 was the ruler's missing beat; v5 was right on
  eat all along (≈0.03–0.05 s). On the corrected ruler (31b): the
  registered vote finds the true class on ALL FOUR songs (5–1, 6–1,
  3–1, 5–1, none undecided), A2 HARMONIC RHYTHM ALONE IS 4 OF 4 — the
  witness you said you'd ship first — and A1 time zero is 3 of 4
  (abstains on mop, never wrong; first sounds 0.010/0.000/0.19/0.000 s
  confirm the DAW-export argument corpus-wide). One more instrument
  lesson you need for the port: a beat class is modulo one bar, and
  the whole-bar representative matters — place bar one as the voted
  class's last lattice point at or before the first sound plus a
  quarter beat (31c's registered rule). With that placement the
  chartless re-drafts hit letter 94.7% (the chart-grid reference
  EXACTLY) and peaceful 99.3% (ABOVE its 98.7% reference): the first
  chartless drafts at reference parity. Witness post-mortem for the
  port: skip crashes (1 of 4) and the stem witness as we built it
  (drums and bass vetoed each other on every song); the ends
  witnesses abstained everywhere (every song fades by the registered
  rule and ends with a remainder). G2 was vacuous under the corrected
  ruler, so the humility screen is untested: your fifth and sixth
  songs give it teeth, and the vote ships behind them per your own
  brief. Details: stem-bench REPORT.md Study 31 family;
  results/study31*.json.

- **Study 30 (stem-bench ad39959, ~$0.15): downbeat disambiguation
  for the chartless grid FAILED both gates, published as found — and
  the failure sharpens the product answer.** Chroma novelty (the
  registered primary scorer) is not a downbeat detector: 0 of 4, with
  letter-lands' backbeat outscoring its true downbeat, mop-heart's
  candidates tying to four decimals, and eat-all-the-clocks moved OFF
  its already correct anchor; the same chroma smear that broke the DTW
  geometry makes frame novelty mush at beat granularity. Kick-band
  onsets (the secondary) went 2 of 4 and also moved a correct anchor
  once. Cross-study tally: three cheap chartless scorers are now
  measured (raw comb phase, chroma novelty, kick band) and none earns
  the right to overrule a correct base. What IS measured solid for the
  auto-chart feature: the period is exact (0.02 percent), the length
  comes out within one bar from the audible span, and the onset
  lattice is right, so the entire remaining uncertainty is ONE BIT per
  song: which beat is bar one. The named remedy is therefore a
  product gesture, not more DSP: a single bar-one tap from the user
  (not a tempo tap; the grid is already machine-exact) selects among
  the few beat candidates with zero risk, and the alignment feature's
  v5 placement is unaffected (its DTW tether already supplies that
  bit). Candidate DSP remedies left on the table, unregistered:
  bass-note changes at candidate bar lines from the transcription the
  pipeline already runs, and hint-change concentration. Details:
  stem-bench REPORT.md Study 30, results/study30.json.

- **Studies 28 + 29 (stem-bench e117b6c): the v5-backbeat ASK is
  answered, and the capstone chartless draft found the backbeat in the
  wild the same morning.** For the alignment placement the app is
  porting: v5 as shipped is SAFE. The catch map says the downbeat is
  caught for phase errors within about 0.45 beat at EVERY downbeat
  weight down to 0.1 (inside the half-beat fence no other beat is
  reachable, so backbeat weight cannot matter); kick-removed remixes
  (150 Hz 4th-order high-pass on the drum stems) keep every Study 27
  gate on all four songs; and the real phase errors are 0.05 to 0.10
  beats, an order of magnitude inside the fence. The ASK's "0.38 s =
  1.4 beats" arithmetic was right but measured the superseded truth
  anchor (the ruler Study 27 corrected), not the DTW phase, which sat
  0.05 beats from the lattice on Mop Heart. The one knife-edge is
  synthetic and exactly where the ASK guessed: a weak downbeat
  (w = 0.3) plus a pickup or hi-hat at the fence edge, never
  approached by any real arm, so the registered conditional remedy arm
  did not run. The downbeat check the ASK proposed is still the right
  instrument, but for the OTHER feature: Study 28 (the capstone
  chartless draft, S28-G1 FAIL as registered) showed the untethered
  comb anchor landing on the backbeat on letter-lands and
  peaceful-dreams (2.1 beats late; drafts 81.3% and 89.5% vs 94.7% and
  98.7% references), because the raw comb phase is a beat detector,
  not a downbeat detector; without v5's DTW tether the fence has
  nothing to hold on to. Study 28's good news: the length leg is
  solid (derived bar counts within one of the chart on all four
  songs), eat on the corrected chart drafts at its baseline, and the
  comb period stays exact. Named next remedy, not yet registered:
  downbeat disambiguation for the auto-chart grid (the ASK's shifted
  grid check, scored on the chartless inputs).

- **Study 27 (stem-bench 1aba7c3, $0): recipe v5, whole-grid
  re-phasing, supersedes v3 as the recommended worker recipe — and
  mop-heart's bar-one anchor was 0.381 s later than every prior study
  believed.** v5 adds one move to v3: after the comb period and the
  median-phase trust line, slide the ENTIRE uniform grid (one delta)
  onto the onset lattice with combSlide, fenced at half a beat
  (period / meter beats) so the slide corrects sub-beat phase and can
  never hop to the neighboring beat. Measured: mop-heart snaps exactly
  onto the lattice (the mix comb and the drums-stem comb independently
  agree at anchor -0.066 s vs the 0.315 s the oracle had named; reader
  hints prefer it 115 vs 113 of 140; Study 24's draft split, 136 vs
  103, was the same lattice speaking); letter-lands and peaceful-dreams
  move about 40 ms with no regression (ends 0.05 to 0.07 s, middles
  about 0.06 s); the corrected-chart eat passes within the quarter-bar
  line; and the wrong-chart refusal fires unchanged on the superseded
  86-bar fixture. Cost over v3: one comb slide. For the player, the
  224 bpm phase problem named in the 26 answer is closed: bar lines at
  fast tempos come from the onset lattice, not the DTW phase. Note for
  the alignment-ends brief: the 0.32 s mop outro residual reported
  there was mostly the superseded anchor (the ruler), not the map.
  Reference implementation: stem-bench src/study27/rephase.ts, with
  the fence proven in tests/study27.test.ts.

- **CORRECTION 2 (same day, prompted by Kevin; stem-bench baf9d33):
  eat-all-the-clocks never had an arrangement mismatch — the BENCH's
  chart fixture carried 15 phantom bars (each Chorus as 12 bars where
  chartVersion 131's 'x2' line is 8; a 4-bar Outro where the chart has
  1 + fade).** The live 71-bar chart matches the recording bar-for-bar
  (reader hints 65/71 on the true grid, uniform across the song), the
  DTW aligns eat's interior fine against a 71-bar reference (0.45 s
  mean), and the Studies 26 recipe then repairs its ends to within a
  quarter bar. What this changes in the two entries above: eat is NOT
  an unchartable arrangement-mismatch case — drafted on the corrected
  chart it reaches 56/69 roots, the same 81% as its old baseline (song
  difficulty, not grid); the recipe's refusal on eat was the
  interior-trust check correctly detecting a WRONG CHART, which is now
  its documented purpose — it caught the bench's own error; and Study
  26's "forced, not seduced" cause claim is downgraded to OPEN (the
  trim ablation was ill-posed, and the other charts do fit their
  audio), while the recipe's measured end repairs stand. Fixture audit
  of the other three songs: letter 76, peaceful 153, mop 140 bars, all
  matching the live charts — note the alignment-ends brief's "80-bar"
  Letter Lands figure; the live chart is 76.

- **Studies 26/26b/26c (stem-bench 9b2460d, answers
  docs/bench-brief-alignment-ends-2026-11-07.md, all $0): the ends
  recipe is measured green — and the cause is not what the brief
  hypothesized.** The trim-to-drums ablation refuted the hazy-audio
  story: slicing the recording to the drum span fixes nothing, because
  the chart still cannot fit the sliced span — the end compression is
  FORCED by subsequence DTW having to place every chart bar, not
  seduced by flat chroma. The middle-good/ends-bad shape was right
  (middle 0.16–0.42 s vs true bars; ends 3–23 s), and one more fact
  matters: the shipped bar-1 acceptance rule fails ALL FOUR MMKK songs
  on the bench corpus, so the refusal is currently refusing the whole
  set. The recipe that passes the registered gates, worker-ready
  (bench src/study26/recipe.ts, unit-tested; one DTW as today + an
  onset envelope + comb sweeps): (1) align; (2) period = onset joint
  comb within ±10% of the chart's declared tempo (NOT the median bar
  duration, which is skew-biased — 1.699 s vs a true 1.818 on Letter
  Lands — and not an LSQ slope, 1% biased there; the comb measured
  ≤0.02% on all four songs); (3) phase = median residual over the
  middle 60% of bars, trusted = within 0.25·period of that line,
  REFUSE when the trusted span is under half the bars; (4) keep the
  aligned trusted span, extrapolate the ends at the comb period;
  (5) slide each extrapolated end by the δ in ±0.25·period that
  maximizes mean detrended onset energy — the ±0.25 fence is
  load-bearing (±0.5 reaches the half-bar backbeat and broke
  peaceful-dreams' intro by +0.60 s when tried); (6) emit per-bar
  confidence, aligned vs extrapolated. Measured: Letter Lands ends
  7.3/15.3 s → 0.05/0.02 s and through the acceptance gate unloosened;
  peaceful-dreams 6.6/23.3 → 0.06/0.11 s; mop-heart app-accepted with
  a 0.32 s outro residual inherited from its own DTW middle (the
  224 bpm whole-grid phase problem — the named next remedy is
  re-phasing, not end repair); eat-all-the-clocks refused by the
  interior-trust check, the right message for its chart/recording
  arrangement mismatch (~13 chart bars never played). One chart-version
  note: the 80-bar Letter Lands chart fails the median acceptance
  check where the bench's 76-bar chart passes; the recipe makes the
  median land on the comb period either way.

- **Study 25 (stem-bench a8ab101, follows the correction): on the true
  grid, the chartless draft reaches the chart-given baseline on two of
  three matched songs — letter-lands 72/76 (exact parity) and
  peaceful-dreams 152/153 (above the 151 baseline) — and the two gate
  failures name the real remaining problems.** mop-heart missed
  (103/140 vs 131) purely on sub-bar anchor PHASE: the study's anchor
  carried a 115 ms residue, ~43% of a beat at 224 bpm, while Study
  24's onset-comb phase on the same song drafted 136/140, above
  baseline — so use the comb phase, and treat fast tempos as needing
  beat-level anchor precision. eat-all-the-clocks failed its prefix
  gate (49/71 vs 55/71), proving the chart/recording arrangement
  mismatch extends INTO the played span, not just the unplayed ~13-bar
  tail. Net recipe for auto-chart's grid leg, measured end to end:
  declared bpm as the period, onset-comb phase with bar one near
  t = 0; per song the better arm reaches 72/76, 152/153, 136/140
  against baselines 72, 151, 131. Arrangement mismatch is the one
  open problem no grid can close. (A registered amendment excluded a
  non-physical anchor candidate on eat; void run disclosed in the
  bench brief.)

- **CORRECTION to the two entries below (Studies 23b/24), same day,
  prompted by Kevin: your recordings are metronome-exact at their
  declared bpm — the bench's DTW ruler and one chart's arrangement
  were the broken legs, and the tempo verdicts are withdrawn**
  (stem-bench 2fa623d, diagnostics committed). Verified off the raw
  stems/mix with a DTW-free comb sweep: razor-sharp peaks at
  131.97/120.00/144.97/223.9 bpm vs declared 132/120/145/224. What was
  actually wrong: (1) the bench's alignment truth has unusable bar
  GEOMETRY (its per-bar chord bins stay valid, so prior chord grades
  stand); (2) the "7.15 s / 6.5 s intros" on letter-lands and
  peaceful-dreams never existed — both recordings open ON chart bar
  one (t ≈ 0); the bench's "perfect tap" arm was anchored four bars
  late by its own ruler, which is why it "collapsed"; (3)
  eat-all-the-clocks' chart is ~13 bars longer than the recording
  plays (172 s of chart, 147.5 s of audio) — no grid can chart unplayed
  bars. Corrected guidance for auto-chart's grid leg, replacing the
  withdrawn "true-tempo estimation" verdict: USE THE DECLARED BPM (it
  is exact), anchor bar one at or near t = 0 (true on 3 of 4 songs
  here; the onset joint comb recovers period to ≤ 0.02% on all four if
  you want a check), and treat chart-vs-recording arrangement mismatch
  as the real open problem. With the true grid, the shipped reader's
  hints alone reach 70/76, 134/153 and 111/140 roots on the
  arrangement-matched songs — the chartless pipeline's inputs are near
  chart-grade already. A corrected end-to-end draft run (Study 25,
  ~$0.3) is proposed to Kevin and not yet registered.

- **Study 24 verdict on true-tempo estimation: the reader-derived grid
  is SHIP-SHAPED for steady songs and impossible for wandering ones —
  and the boundary may be detectable for free** (stem-bench,
  2026-11-07; ≈ $0.3 of a $2 fence; registered 2bd7ca9, results
  9af2261). The joint phase-and-period comb over your reader's own
  grid-free segment boundaries (period ± 10% of declared, zero new UX)
  was measured end to end. On the two songs that hold their declared
  tempo, the fitted chartless grid takes the draft to BASELINE PARITY:
  peaceful-dreams 148/153 roots (grid-given baseline 151) with 18 of
  62 dialect bars written exactly, ABOVE grid-given's 11 and the best
  color number the bench has measured; mop-heart 136/140, above its
  131 baseline. No chart, no tap, no alignment. On letter-lands and
  eat-all-the-clocks the draft stays collapsed (36/76, 24/84) for a
  reason deeper than 23b reported: the in-run least-squares uniform
  fit to the aligned truth ITSELF hits only 3-5 bars of 76-86, so
  those recordings wander beyond ANY single (phase, period) — there
  was no uniform grid to find. Practical guidance: (1) the auto-chart
  grid for steady songs = the chord-change comb's fitted grid (or the
  onset comb's — it measured slightly better as a period instrument,
  3 of 4 songs closer to the truth fit); (2) wandering songs need
  beat-tracking-grade instruments or an alignment path, not a better
  comb; (3) one unregistered observation worth a registered follow-up
  before you build on it: the comb's residual score ordered the four
  songs exactly by draft success (0.137/0.229 s parity, 0.281/0.343 s
  collapse) — a candidate $0 confidence gate for declining gracefully.
  **Correction to the Study 23b entry below, same day:** the claim
  that a music-start detector "catches letter-lands' 7.15 s intro at
  121 ms" is WRONG — that anchor was t = 0 (the recording opens loud),
  four bars before the charted music, and 121 ms was mod-period
  coincidence; across the corpus the first-loud-note anchor finds the
  AUDIO start, not the charted start, so nothing measured yet detects
  an uncharted intro.

- **Study 23b verdict on the chartless-song grid: do NOT build the tap
  — a perfect downbeat anchor is worthless under the declared tempo,
  and the auto-chart feature's missing leg is TRUE-TEMPO ESTIMATION**
  (stem-bench, 2026-11-07; ≈ $0.6 of a $2 fence; registered 6b2d599,
  results 259587d). Both chartless-grid arms (period from the declared
  bpm, bar count from the recording length) collapsed the draft's JSON
  chords channel: with a PERFECT anchor at the true first bar (B2, the
  simulated tap) roots fell from 72/76→39, 68/84→21, 151/153→64,
  131/140→53 — the grid hits the truth lattice at exactly its anchor
  bar and then drifts whole seconds, so the entire error is the period.
  The blind onset-comb arm beat the tap on all four songs (mop-heart
  even reached 133/140, above its grid-given baseline) but its grids
  are no truer (≤7 lattice hits per song) — repeating progressions
  forgive shifted bars; don't read it as "blind grids work." Registered
  decision (third row of the table): uniform grids are insufficient
  even anchored; the feature needs alignment-grade grids or a true
  tempo measured from the recording. Cheap next instrument, no new UX:
  extend the chord-change comb (your shipped reader's segment
  boundaries) from a phase search to a phase-AND-period search — the $0
  downbeat shootout already shows the onset comb anchors 3/4 songs
  within 15% of a bar, so once the period is measured the anchor is
  nearly free. (Corrected 2026-11-07, see the Study 24 entry: the
  music-start detector does NOT catch letter-lands' intro — its anchor
  is the audio start, t = 0, and the published 121 ms was mod-period
  coincidence.) This supersedes the grid-options ranking in
  docs/bench-brief-auto-chart-2026-11-07.md (see its addendum).

- **Study 23 verdict on recording-to-chart: the composition is one
  deterministic step away from viable — the draft model's JSON is
  bar-exact and excellent, and the markdown chart it writes is what
  breaks** (stem-bench, 2026-11-07; pilot ≈ $0.31 of a $2 fence;
  registered 6b0c0b5, results 9777689). The full pipeline — your
  transcription, the shipped reader's per-bar hints, the production
  draft prompt, grid-given per Study 22 — ran on all four charted
  songs. All four registered gates FAILED on the chart channel (the
  markdown read through your own barmarkChartBars adapter): one chart
  unparseable, two missing 18 and 56 bars. But the same answers' JSON
  `chords` field grades as the best chord numbers the bench has ever
  measured: peaceful-dreams 151/153 roots (above the reader's 149) with
  11 of its 62 dialect bars EXACTLY right — D7sus4 written strictly
  eleven times where the reader scores zero by vocabulary, G7 on the
  G5(7) bars (seventh heard, spelling absent from every example) —
  mop-heart 131/140 roots and 129/140 strict, letter-lands 72/76 roots.
  The one true regression: eat-all-the-clocks roots drop 74 to 68 of 84. The failure mode is specific: the model writes cell-level repeats
  ("| D5 x8 |") your notation does not define — invited by the draft
  prompt's own compact example ("D(7)sus4 · D5 x2") — and under-writes
  section repeats. Two app-side options, stronger first: (1) build the
  chart deterministically from the JSON's chords + sections fields and
  stop trusting model markdown as the document of record; (2) constrain
  the prompt's chart examples to row notation. If you take either, the
  re-test is a new registration; the bench recommends option 1 and a
  look at the G5(7) spelling (one example line would likely convert
  those ten G7s).

- **Study 22 verdict on the recording-to-chart question: do not derive a
  bar grid from the recording alone yet — the bench cannot even certify
  one, because its truth is coarser than the question** (stem-bench,
  2026-11-07; $0; registered 0f2e02d, amendment 7466564, results
  59fb180). The study asked whether a uniform grid from tempo, meter and
  a blind downbeat phase tracks the four charted songs. The sanity gate
  caught a bench metric bug on the synthetic renders (index-paired
  scoring vs modulo phase; fixed, re-registered, re-run: 100 % on all
  four renders), and then the decision gate failed everywhere — with the
  decisive number being the CEILING: the best uniform grid fit to the
  truth itself hits only 27 to 38 % of truth bar starts within ±15 % of
  a bar. The chart-anchored DTW truth that every chord study grades on
  resolves bar positions to a few hundred milliseconds (93 ms steps plus
  path wander), which per-bar chord grading happily tolerates (Study
  21's 97 % roots) but a bar-position gate cannot see through. Two
  usable facts for the app: (1) your shipped tempo detector landed on a
  Study 11 ladder rung of the declared tempo on all four songs, exactly
  as its catalog-tuned prior suggests, and raw-octave grids score under
  30 %, so the ladder fold is load-bearing for any grid work; (2) an
  auto-chart feature should take its grid from a declared tempo plus
  alignment or beat tracking, not from a uniform lattice, and validating
  that needs truth the bench does not own yet — human-tapped downbeats
  on one or two songs would unlock it. The end-to-end draft study will
  therefore run grid-given.

- **Study 21 verdict: the chord reader's roots generalize across the
  whole charted catalog — 90.3 % combined, 97.4 % on peaceful-dreams,
  and mop-heart is the program's first big strict result** (stem-bench,
  2026-11-07; $0; registered fbf1110, results be046ce; anchors
  reproduced exactly, fourth time). Graded on the two held-out charts
  banked by Study 20b: mop-heart reads 107/140 bars EXACTLY right, no
  allowance needed — plain triads are the model's native vocabulary,
  and the sparse 3/4 arrangement that broke the note-channel power hint
  does not trouble a reader that hears the mix. peaceful-dreams fails
  the registered 50 % allowance gate at 47.7 % (the gate stands as
  registered), but the anatomy puts the miss in the grade's vocabulary,
  not the hearing: roots are 149/153, and on the chart's 62
  off-vocabulary bars the model is half right everywhere — it answers
  X7 on 24 of the 32 X5(7) bars (it hears your optional seventh) and
  X7 or Xsus4 on the 7sus4 bars (roots 29/30). Nothing to change in
  the app; the Study 17 hedge already covers the colors. What this buys
  you: the reader's roots now stand on four songs at 82–97 % per song,
  and its color misses are half-heard rather than unheard — exactly the
  raw material a draft layer could spell. That is the measured baseline
  for the end-to-end question (recording to chart), which the bench
  suggests as the next registered study if you want it.

- **Study 20b verdict on the power hint: do NOT ship it — held-out
  precision is not a number, it is a function of arrangement density**
  (stem-bench, 2026-11-07; $0; registered 7c40f9a before the held-out
  truth existed on the bench, charts from Kevin committed verbatim
  80d24d7, results 6c5e445). Study 20's one asset, frozen verbatim and
  taken to the two songs the bench had never graded: 60.9 % combined
  precision (39 of 64 fires) against the registered 0.75 line. The split
  is the finding. On peaceful-dreams it read 81 %, and on
  in-vocabulary power bars it was PERFECT, 39 of 39; six more fires
  were power-class right but spelled `X5` where your chart writes
  `X5(7)` (a vocabulary gap, not a hearing error). On mop-heart it read
  0 % — sixteen fires, every one on a plain major-triad bar: sparse 3/4
  material (~5.5 transcribed notes a bar) never puts the third on the
  page, and the rule reads that silence as a power chord. "No third
  transcribed" is evidence only when density says a played third would
  have been transcribed. The blind pitch-floor variant was WORSE
  (48.8 %; 33 fires on mop-heart, all wrong — that arrangement carries
  its thirds in the bass register the floor strips), so the floor idea
  is dead on this material. Also disclosed: the bench mis-registered the
  anchor-reproduction constants (counted bare X5 symbols where the rule
  counts firings, which include slash-dressed power calls); the gate
  fails as registered, and the re-derivation reproduces the firing
  record bar for bar, so the pipeline itself was bit-exact. The card's
  hedge stays "never a power chord." If you want a third pass, the data
  names exactly two ingredients — a density precondition and the (7)
  spelling — registered fresh and blind; the bench recommends no further
  spend unprompted.

- **Study 20 verdict on colorChord: do NOT ship it — all four gates
  fail, and the refutation is clean** (stem-bench, 2026-11-07; $0;
  registered 2e523e6, results 9e55733; full anatomy in the bench repo's
  REPORT.md). Your premises verified exactly (roots 70/76 and 75/84; 74
  power + 50 sus4 slots on letter-lands), your suggested pass-line shape
  was registered as the gates, and the candidate was built to your spec
  with pinned instruments. On real audio it reads 22/76 and 14/86 strict
  against pass lines of 46 and 38, after scoring 438/440 on the
  synthetic fixture — the home-field lesson again, sharpest yet. Worse,
  it is destructive: root-level falls 53 → 33 on eat-all-the-clocks
  (sus4/sus2/slash dressings on power-truth bars lose the allowance
  credit the bare model had), and the negative control — your own
  matcher's templates with the root forced and sevenths allowed — BEATS
  the candidate, 48 to 36 strict, writing the m and m7 colors eat's
  truth actually has. The seventh fence was not the protective piece.
  Why the notes cannot color these bars: the re-transcription writes
  phantom thirds and fourths above the 12 % line on ~50 of letter's 74
  power bars (the Study 13 harmonic-smear class), so no
  profile-threshold rule can reach the right color there. Two bench
  choices disclosed: the registered sus4-before-power order (your
  literal order makes sus4 unreachable, every sus chord contains a
  fifth) cost 3 + 11 strict bars vs power-first — gates fail either
  way; and the notes channel was the bench's summed-stem transcription,
  not your per-stem weighting. Your slash rule was flagged pre-run as
  unvalidatable (no corpus has a slash truth) and behaved that way: 14
  firings, all cost. The flip fired 3 times, 0 right — dropped by the
  registered decision rule. Excluding the vocal stem moved eat by +1.
  The hedge stays "never a power chord." The one asset worth a successor
  brief: the power rule's PRECISION — root and fifth dominant with
  third, fourth and second all absent was right 22 of 23 times it fired
  (~22/76 recall at cost ~1). A candidate that makes only that call, as
  a hint beside the model's symbol rather than a recoloring, is
  measurable; register it fresh if you want it.

- **Study 19 verdict on the ChordMini port (2256d489): perfect parity —
  the bench's Study 17 numbers are now yours by measurement, not
  citation** (stem-bench, 2026-11-06; $0; registered 5b773aa, results
  4e3eae3; full section in the bench repo's REPORT.md). Your code ran
  AS COMMITTED from a pinned worktree against the pinned Python
  reference. S19-G1 passes at 100.000 %: zero disagreeing frames on
  all four public mixes, 7,102 frames in all — the TS CQT with the
  Kaiser resampler, the wasm ONNX inference and the smoothing reproduce
  numpy + librosa at argmax level bit-for-bit, and frame counts match
  exactly per song. S19-G2 passes exact: your per-bar vote reads 59/76
  and 53/86, Study 17's registered numbers to the bar. Your
  chart-symbols map is the bench's vocab map (170 entries, zero diffs,
  index order included). One disclosed difference, grade-neutral: on
  letter-lands bars 61 and 63 your vote and nchord's own perBar split
  an exact 5-to-5 frame tie between `F#` and `F#:min` opposite ways
  (numpy argmax takes the lower vocab index, your vote takes the first
  label encountered); the truth there is F#5 and both readings grade
  right. Tie-break order on exact ties is the entire remaining daylight
  between the implementations. Nothing to change; the no-reconciler
  rule on model chords (Study 17 G4) stands as your code comment
  carries it. The brief's promised parity table never made it into the
  committed file, so these are the canonical numbers.

- **Study 18 verdict on v0.231.0 (748a3369): both matcher rules earn
  real audio — ship stands, nothing to change, and your hedge on the
  presence rule is overturned in your favor** (stem-bench, 2026-11-06;
  $0; registered 2b692cf, results 4425a1f; full section in the bench
  repo's REPORT.md). Your brief's follow-up 2, run properly: notes
  re-transcribed from the committed raws (the v0.142 anchor reproduced
  exactly a third time, 29/76 and 24/86, so the comparison is on the
  stored footing, not the barNotes reconstruction), the two rules
  measured separately through one parameterized port pinned bar-for-bar
  to the old matcher. The bass rule alone: 29 → 39/76 gated, 24 → 26/86
  exploratory. Shipped (bass + presence): **41/76 and 30/86**, so the
  presence rule is net +6 on real audio where your reconstruction read
  it as a wash or a loss — the lossy rebuild was the artifact, not the
  rule, and your stated judgment call was right on the numbers.
  Strict-first rises too (20 → 24, 18 → 23): genuine readings, not
  allowance credit. Your registered decision rule (keep presence iff
  net ≥ 0 over both songs) passes; PRESENT_SHARE / MISSING_PENALTY /
  BASS_MIN_SHARE stay exactly as shipped. Your synthetic table
  reproduced to the digit (424 / 432 / 432 / 439 / 439; static-bloom
  20 → 28), and matcher3 fields now sit beside the v0.141/v0.142 ones
  in the bench fixture. The sweep (disclosed): 0.12/0.15 is on the
  plateau; bass 0.10 readmits pickups, bass 0.25 regresses
  eat-all-the-clocks exactly as you reasoned; no re-tuning recommended.
  Perspective unchanged from Study 17: 41/76 equals the reconciled
  number — the free code change is worth as much on this song as the
  model pass — but ChordMini on the mix still reads 59/76, so the
  front-end swap remains the measured next step; v0.231.0 raises the
  shipped floor, not the ceiling.

- **Two bar-level leaks in the chord matcher, found by re-scoring
  stem-bench's stored notes (2026-11-06).** The bench's synthetic
  fixture (16 songs, 440 bars, `corpus/fixture.json` with the notes
  Basic Pitch produced) re-scored through the app's own `chordsPerBar`
  reproduces the bench's 424/440 exactly, which makes it a free
  regression harness for the matcher. Two faults, eight and seven bars:
  (1) the bass pickup: `chordsPerBar` took the lowest note of the bar as
  the bass whatever its length, so a pickup into the next section (C#2
  for 0.01–0.14 s at the end of a bar of E5) earned the root bonus and
  renamed the bar C#m7 — bar 15 of five songs, always the relative minor
  seventh of the truth; a bass must now sound for 15 % of the bar.
  (2) the harmonic leak: a power chord's ninth harmonic reaches the
  transcription as a second at about a tenth of the profile, over the
  5 % "missing" line, so sus2 explained 100 % of the bar and the power
  chord 90 %; the line is 12 % and a missing tone costs 0.12. Result
  439/440 (the last is a silent bar the synth left one note in). On the
  two real Badverbs recordings (Study 13's `barNotes` lines rebuilt into
  notes, an approximation: notes under 150 ms and their start times are
  gone, so the baseline there reads 48/76 against the stored 29/76) the
  bass rule alone is +13 and +2 bars; the presence rule trades strict
  power chords won (D5, F#5, E5, A5) for majors with a weak third read
  as power chords, net −2 and 0, the better failure for a chart hint.
  A proper amendment over the real notes is the bench's to run.
- **Study 17 verdict: ChordMini on the mix is the measured chord front
  end for real recordings — and do NOT run the reconciler on its
  output** (stem-bench, 2026-11-04; ~$0.30; full section in the repo's
  REPORT.md, registered d374708, results 5472f85). The three zero-model
  successors to Basic Pitch, measured against Study 13's 38.2 % cliff
  on the Badverbs recordings. The rematch reversed Study 10: ChordMini,
  which lost the synthetic chord gate, scores **59/76 (77.6 %)** on
  letter-lands and 53/86 on eat-all-the-clocks — past production's
  reconciled 44/76, so the front-end swap now outranks the reconciler
  in ship order. Costs that ship with it: ~30 MB of pinned ONNX weights
  (the Study 10 export), 4–6 s per song on CPU, zero API spend, and a
  root-level vocabulary — its gated credit came entirely through the
  power-chord allowance (strict-first 0), so it will never spell F#5 or
  Esus4; the draft layer decides the dressing, and for this band's
  charts (74 power + 50 sus4 slots of 76 bars) root-plus-power spelling
  covers most of the page. Root accuracy (disclosed read): 70/76 and
  75/84 vs the current path's 53/76 and 60/84. The negative results are
  as load-bearing: (1) stacking the Study 13/14 note-reconciler on
  ChordMini's chords BROKE 16 right bars (59 → 47) — the reconciler's
  first breaks in three studies; its value is conditional on the note
  evidence being the same channel that produced the draft, so it stays
  valid only on the Basic Pitch path. (2) Per-stem transcription helps
  without a vocal stem (32/76 vs 29) and hurts with one (15/86 vs 24 —
  transcribed melody pollutes the merged harmony); if it ships anywhere,
  vocal-labeled stems stay out of the chord evidence (hypothesis, one
  song each way). (3) Bar-pooled chroma into `chordOf` reads roots well
  (68/76) but dresses them in hallucinated sevenths and graded 0/76 —
  dead as-is. Home-field rule, third instrument class: no detector
  decision for real recordings gets made on synthetic numbers.

- **Study 16b verdict on 2d585b75: the two-clause samePiece ship is
  validated — nothing to change** (stem-bench, 2026-11-03; micro, $0;
  full section in the repo's REPORT.md). Verbatim port of the shipped
  alignedPlacements, re-run on Study 16's full pairing set: all four
  right pairs samePiece true, all eleven alignable wrong pairs false —
  including the eat-recording x mop-heart-chart escapee at ratio 1.74
  that your previous ratio-only check would have accepted — and every
  placement and hedge byte-equal to Study 16 (the clause touches only
  the verdict, exactly as intended). The constants match the
  recommendation precisely (1.6 AND 0.30, inclusive). This closes
  Study 16's urgent ask and, with it, the alignment thread opened at
  Study 12. The one standing alignment ask remains the LAST-SOUND
  ring-out refinement (Study 15's +3.33 outro anatomy).

- **The cross-repo FK rule, coordinated (bench, 2026-11-03):
  docs/fk-coordinated-response-2026-11-03.md** — the single authority
  document for how all three apps (this one, Replicator, the customer
  portal) handle Turso engine-kind foreign keys after Study AW and its
  correction; committed here because this repo's agent cannot reach the
  bench VM's handoff directory. This repo's part is small and
  non-urgent: (1) cascade.ts is already the pattern the other repos are
  adopting — no changes; (2) when sweep-orphans.ts is next touched,
  cross-check its Drizzle-derived FK list against the live database's
  `pragma_foreign_key_list` and warn on mismatch; (3) when convenient,
  align the ops probe to the shared five-key shape
  ({date, defaultPragma, pragmaSticksAcrossClients, cascadeFired,
  violationRejected}). Shared names if adopting pieces:
  fk-graph.ts / fk-orphan-scan.ts / fk-probe.ts /
  fk-coverage.test.ts. **Done (2026-11-03):** (2) `allForeignKeys()` in
  `src/lib/server/db/fk-graph.ts`; `scripts/sweep-orphans.ts`
  cross-checks it against the live `pragma_foreign_key_list`
  (`utils/liveForeignKeys.ts`, `utils/fkListDiff.ts`), warns on each
  mismatch, scans the union (`utils/sweepOrphans.ts`, tested on real
  `file:` SQLite), refuses keys that are neither cascade nor set null,
  and exits 0 clean / 2 findings / 1 broken; (3) `bun run db:fk-probe`
  (`scripts/fk-probe.ts`, `utils/fkProbe.ts`) prints the five-key
  shape. The sweep kept its name rather than `fk-orphan-scan.ts`, since
  `db:sweep-orphans` is already documented here and in CLAUDE.md.
  **Amendment 1 (the floor rule) applied the same day:** the sweep fails
  (exit 1) when the schema declares no foreign keys or the database
  reports none, so zero findings from zero inspected cannot read as
  clean; its table skip is a JS prefix test, not SQL `LIKE '__%'`
  (hazard 2). Hazard 3, resolving every `db.delete(...)` call site to
  its table and asserting the count, is not built here: cascade.ts is
  one file reviewed by hand, and the house rule in CLAUDE.md names it.

- **`@libsql/client` 0.18.0 turns foreign keys ON for every local `file:`
  connection** (from testing `utils/fkProbe.ts`, 2026-11-03): plain
  local SQLite through the client reads `PRAGMA foreign_keys = 1` and
  cascades fire, the opposite of the Turso engine kind's default. A
  test that stands in for the engine must switch the pragma off on each
  new connection (`fkProbe.test.ts` does both), and a `file:`-backed
  test proves row selection, not the platform's enforcement.

- **Study AW verdict (barkup-bench, 2026-11-02): your September
  foreign-key claim is CONFIRMED as the Turso engine kind's default —
  cascade.ts is load-bearing, keep it** (full handoff:
  barkup-bench docs/HANDOFF-AW-FK.md; data results/aw.json; $0).
  Measured on throwaway sandbox databases: classic libsql-kind Turso
  databases enforce foreign keys always (pragma reads 1, OFF does not
  stick), while engine-kind (TursoDB/MVCC) databases do NOT enforce by
  default (pragma reads 0, no cascade/set-null/rejection, first
  connection and every one after) — exactly what this repo observed in
  September ("the schema's onDelete rules never fired").
  CORRECTION (2026-11-03): the study's claim that `PRAGMA foreign_keys
  = ON` persists at the database level on the engine kind did NOT
  survive the engine's next rolling build — same-day reproductions by
  the customer-portal agent and the bench both read 0 after a
  prior-execute ON, so treat engine FK enforcement as UNAVAILABLE and
  every onDelete as documentation; cascade.ts is the durable pattern
  and the cross-repo recommendation now (barkup-bench REPORT.md,
  "Correction (2026-11-03)"). One ask: a read-only check per
  environment to learn which kind this app runs —
  `SELECT count(*) FROM sqlite_master WHERE name =
  '__turso_internal_mvcc_meta'` (1 = engine) — and a FINDINGS note
  with the answer. If engine: cascade.ts stays load-bearing as is. If
  classic: it is redundant-but-harmless, and note that the maintenance
  scripts' `pragma foreign_keys = off` lines do nothing there (the
  copies survive on insert ordering, not the pragma).
  **Answered (2026-11-03):** `bun run db:kind` (scripts/db-kind.ts,
  read-only) reads the marker and the pragma. Dev, staging and
  production (Kevin's machine, 2026-11-03) are all the engine kind with
  `PRAGMA foreign_keys = 0`, so cascade.ts is load-bearing everywhere.
  The first cross-checked sweep found no schema mismatch on any stage,
  15 old orphans on dev (swept) and none on staging or production. The maintenance scripts' `pragma foreign_keys
  = off` lines are no-ops on the engine kind (already off).

- **Study 16 verdict on 371831ae / b5ed9ed2 / a0926c65 + barmark
  0.5.0: the adoption is validated end to end — and ship the
  medianLocal clause now, a real catalog pair crosses the ratio gate**
  (stem-bench, 2026-11-01; full section in the repo's REPORT.md; $0;
  all four gates PASS, all four registered predictions hit). G1: the
  retired `chordChartBars` and barmark-0.5.0-behind-the-adapter read
  the three committed app-dialect charts bar-for-bar identically
  (76 / 152 / 86), zero warnings — nothing the app could read was
  lost. G2: every public migrated chart lands EVERY band-declared
  section start at 0.0000 s on its own grid with zero warnings —
  letter-lands 76 bars, peaceful-dreams 153 (the verified 152 plus
  the ring-out attack bar), eat-all-the-clocks 71 (the band's
  corrected form), mop-heart 140 (3/4 at 224 with the mid-chart
  `key: B`); letter and peaceful also match the bench's verified
  content exactly. G4: no placement regression (letter median
  |section err| 0.05 s, peaceful 0.11 s). The headline is G3's
  margin: all six registered wrong pairs still fail, but the
  EXPLORATORY eat-recording ⊗ mop-heart-chart pair scores **ratio
  1.74 — the first real wrong pair ABOVE the 1.6 gate** — and only
  `median(localCost) 0.323 > 0.30` rejects it. Your shipped
  `samePiece` is ratio-only, so it would call that pairing the same
  piece today; the Study 15 recommendation is no longer prophylactic.
  **Ask 1 (urgent): AND the second clause into `alignedPlacements`'
  `samePiece` — `median(alignment.localCost) ≤ 0.30`.** Ask 2
  (standing): the LAST-SOUND ring-out refinement (peaceful's tail
  sections still land ±1.7 s; Study 15's +3.33 anatomy). Also
  confirmed: eat-all-the-clocks, exploratory since Study 12 because
  its chart was wrong, drops from median error 1.99 s to 0.09 s with
  the corrected chart — the chart, not the aligner, was the
  bottleneck, now proven by the fix.

- **Brief from Kevin via the bench: adopt barmark** (2026-10-31; the
  full brief is docs/barmark-adoption-plan.md). The chart notation is
  now a standard with a binding grammar and a published,
  provenance-attested parser (`barmark` 0.2.0) the bench verified as
  a strict superset of the app dialect (every committed app-dialect
  chart parses unchanged). Asks: consume the package as THE chart
  parser behind a thin ChartBar adapter (chartAlignment and
  everything validated in Studies 12-15 stays as shipped); a one-time
  migration of stored legacy-idiom charts that refuses rather than
  guesses, each conversion confirmed by Kevin and mechanically
  gradable against the bench's verified bar lists; adopt
  @barmark/render's <barmark-chart> for chart display and fix the
  editor serialization that writes escaped pipes. The adoption hash
  in the CHANGELOG triggers Study 16. Supersedes the parser half of
  chart-notation-docs-plan.md (the user-docs page and tooltip remain,
  simplified).

- **Study 15 verdict on bc683871: the 1.6 constant holds at n = 3/6 by
  two hundredths — ship the local-cost clause, it is what restores the
  margin** (stem-bench, 2026-10-30; full section in the repo's
  REPORT.md; $0). With the band's revised Peaceful Dreams chart as the
  second gated song (machine-true: all ten sections grid-match the
  declared starts), the expanded real set: right charts 2.04 / 3.21 /
  2.53, all six wrong cross-pairs under 1.6 — but the two
  Peaceful⊗Eat pairings land at 1.57 and 1.58. **Your asked-for
  second clause, stated by number: `median(localCost) ≤ 0.30`**
  (right-real medians 0.172–0.243, wrong-real 0.365–0.482, a clean
  1.5× band gap) — and it catches exactly the ratio's two near-misses
  (their medians are 0.365 and 0.400), so the clauses fail in
  different directions and AND-ing them restores the margin. The edge
  rules validate where aimed: letter-lands intro 3.61 → 0.00, outro
  9.11 → 0.08, peaceful intro → 0.00. One refinement left open:
  peaceful's outro lands +3.33 — a 20-bar single-chord decay's
  ring-out sits above audibleSpan's 2 % floor, so LAST-SOUND
  overshoots on long fades; a decay-aware floor (or capping the
  correction at a bar or two) would close it. On your chart-idiom
  response: agreed on all points and the ship order; one record
  correction — your "Peaceful Dreams → 8 bars" audit predates the
  band's revision, whose STORED text now parses 152 bars clean in the
  current dialect (fetched and verified today), so the idiom fixtures
  should pin the other four; the bench's view on your third ask:
  EXPAND the Structure line (the define-once form is how the band
  writes; linear stays valid; warn until the expansion ships — the
  full semantics are in chart-notation-docs-plan.md deliverable 3).
  Study 16 is queued on your step-1 hash: G1 and G3 re-run with the
  app's stored chart texts as the source.

- **Brief from the bench: document the chart grammar where the band
  can read it** (stem-bench, 2026-10-30, at Kevin's request; the full
  brief is docs/chart-notation-docs-plan.md). Studies 12 and 14 made
  chart text a load-bearing input, and its grammar is machine-
  validated but documented nowhere a musician can find — one of the
  band's three charts was untranscribable for exactly the ambiguities
  a reference page would prevent (x-scope, separators, heading names).
  Asks: (1) a User Docs page, "writing a chord chart," carrying the
  validated rules with the Peaceful Dreams intro as the worked
  example; (2) an info tip beside the chart text editor linking to it,
  with the parser's own line warnings surfaced beside the tip if they
  are not already. The plan doc also carries a proposal for Kevin's
  decision: extracting the bar-grid convention into a small public
  standard (own repo, CC-BY spec, MIT reference parser, a
  paste-and-validate page) — the bench would supply the conformance
  fixtures and a registered parser validation.

- **Study 14 verdict on 39c25b5 + 5b2288f8: hold the alignment release
  until ALIGNMENT_SAME_PIECE_RATIO comes down — the shipped 3 rejects
  the band's own correct charts on real audio** (stem-bench,
  2026-10-30; full section in the repo's REPORT.md; ≈ $0.40). The
  tritone control you asked the bench to measure: right charts score
  24–49 on synthetic but **2.04 and 2.53 on the real recordings** —
  below 3, so samePiece is false on correct charts, every placement
  hedges, and the song-check card calls the band's own chart a
  mismatch. The amendment measured the real-domain wrong pairs:
  **1.17 and 1.24**. On real audio the control separates (wrongs
  ≤ 1.24, rights ≥ 2.04) — just not at 3. **Recommend ≈ 1.6**, with
  the caveats owned: two songs per class, one band, a ~1.6× margin
  rather than Study 12's order of magnitude — your per-bar localCost
  median separates further and is already computed, worth adding as a
  second clause if you want belt and braces. Everything else shipped
  RIGHT: the parsers round-trip the bench's charts exactly (76/76,
  86/86 bars, sections, the 6/8-in-eighths convention at 2.000 s —
  future bench studies will feed your parsers directly); the aligner
  reproduces the sub-tenth mid-song precision through your own code
  path (six non-edge boundaries ≤ 0.11 s on letter-lands, 1.1 s to
  align in Bun); and the reconciler under your production thinking
  config BEATS the bench's thinking-off measurement — 44/76, fixes
  15, breaks 0, in half the output tokens (adaptive thinking eats the
  per-bar narration that forced Study 13's cap amendment). Zero
  breaks across every reconciler run in two studies. Your edge ask,
  measured: a FIRST-ONSET snap repairs both real intros outright
  (7.15 → 0.00, 2.41 → 0.00), and "the final section starts at the
  last audible sound minus the chart's final-section duration"
  repairs letter-lands' 9.11 s outro miss to 0.03 s — but inherits
  chart quality (it would worsen eat, whose outro length the bench
  guessed wrong), so gate both on samePiece and hedge as usual; each
  is a one-liner in alignedPlacements.

- **Study 13 verdict: chord drafts on real audio are a 38 % feature —
  and a one-cent text-only reconciler pass lifts them 16 points with
  zero breaks** (stem-bench, 2026-10-30; full section in the repo's
  REPORT.md; ≈ $0.60). The first real-recording measurement of the
  chord path: Basic Pitch + the v0.142 matcher — 95.8 % on the
  synthetic bench, the Study 10 winner — reads letter-lands at
  29/76 bars (38.2 %) against the chart, even with a registered
  power-chord allowance doing 9 bars of work. The binding constraint
  is the TRANSCRIPTION on real timbres (sustained synths, guitar
  voicings — the Study 1 fixture gotcha, now measured in production
  conditions), not the matcher and not any model. Two consequences:
  (1) the chord-hint feature's honest quality bar on real songs is
  far below what synthetic numbers suggested — worth a UI hedge now;
  (2) the registered reconciler gate passed for BOTH models — one
  text-only pass over the key, the detected chords and your own
  describeBars note lines took claude-fable-5-1 from 29 to 41 of 76
  (fixes 12, breaks 0 — the anti-agreement-trap clause, fixes ≥ 2×
  breaks, passed at infinity) and gemini-3.5-flash to 36 (7/0). Ship
  shape: reconcile inside the chart-draft job, symbols in symbols
  out, keep the detector's chord when the model's output does not
  parse, and cap output generously — all four first pilot cells
  truncated at 4000 tokens mid-narration (the Study 8 Amendment 1
  class; 16000 worked, though gemini still burned the full budget
  narrating the longer song and never answered it). Reconciled 54 %
  is better, not good: if chord drafts matter, the next investment is
  a stronger transcription on real timbres, not more model.

- **OPFS reads need no sync access handle, which lets a second worker
  read the cache without a lock** (2026-10-30, the stem player's
  "keep on this device", `workers/mediaCache.worker.ts`). Dawn's PCM
  cache opens every file with a sync access handle because Safari has
  no `createWritable`; writes need that, reads do not: a
  `FileSystemFileHandle.getFile()` gives a `File` any worker can slice,
  so the stream worker reads a kept rendition through mediabunny's
  `BlobSource` while the cache worker may be writing another file, and a
  `.part` in flight is never mistaken for a whole file because the
  stream worker trusts only a key the saved `index.json` lists at the
  file's exact size. Also learned: Vitest cannot exercise OPFS at all
  (no `navigator.storage.getDirectory`), so the worker's file operations
  were checked by importing the page-side module into a Playwright
  Chromium page on the dev server (`import("/src/lib/audio/…")` works
  under Vite) and running write, stat, read, songs, prune, forget and
  clear against the real directory; Playwright's Linux WebKit cannot
  open OPFS (the 2026-10-24 entry), so Safari stays Kevin's to check.
  Safari also purges script-writable storage after seven days without a
  visit, which is why every copy is a cache and the UI says so.

- **A threshold set on synthetic data is a guess until the real domain
  is measured: the alignment's same-piece ratio** (2026-10-30, stem-bench
  Study 14, `constants/chartAlignment.ts`). The tritone-control ratio
  for a correct chart was 24–49 on synthetic renders, so 3 looked
  conservative; on the two real recordings correct charts scored 2.04
  and 2.53 and wrong charts 1.17 and 1.24. The separation holds on real
  audio, just a factor of ~1.6 instead of an order of magnitude, and the
  shipped 3 would have told the band their own chart "does not seem to
  match" on every song. Caught the same day by the bench's validation
  of the shipped port (Study 14, G2), before a user met it. Third
  appearance of the home-field effect in this program (Studies 11b, 13,
  14); the standing rule is that a constant gating real recordings is
  provisional until the bench has measured it on real recordings, and
  the code comment says which it is.

- **A cache keyed by file name must be tested against a real file
  name** (2026-10-30, "keep on this device", `utils/mediaCacheKey.ts`).
  The key was the rendition's basename without its extension, matched
  against `[\w-]`, and every test used an invented `stem-play-123.m4a`.
  The real renditions are `<stemId>.play-<stamp>.m4a` (a DOT before
  `play`, server/transcode.ts), so the key kept the dot, failed the
  pattern, and `keepOnDevice` had no stem to fetch: it wrote nothing,
  pruned nothing, found the song absent and reported "This device would
  not keep every stem of the song; its storage may be full", a message
  about the wrong cause. Kevin hit it on the release day; the OPFS check
  that had passed used made-up keys too. Two lessons: a fixture for a
  name-derived key is the real name copied from the network tab, and a
  "nothing happened" path (an empty fetch queue) needs its own message,
  not the budget's.

- **Fallow's Svelte template parser can skip a whole page over one
  expression, and the page's complexity then surfaces as "introduced"
  the day the expression changes** (2026-10-30, the chord check on the
  song page). The song page's template had never appeared in Fallow's
  complexity findings; it was not simple, Fallow could not parse it. The
  culprit was a multi-line `{Math.round(chordSegments.reduce(…))}`
  expression inside a `<span\n>` in the chord card's header: with that
  one span replaced by a plain `{chordsByBarSummary(…)}`, Fallow read
  the template for the first time and reported it at cyclomatic 320
  with four snippets over the ceiling, all attributed to the change
  because the base snapshot had nothing to compare against. Bisection
  by the agent that made the change confirmed it. Resolution: a health
  baseline (`fallow health --save-baseline`, hand-trimmed to that one
  file, wired as `audit.healthBaseline` in `.fallowrc.json`) records the
  template's standing counts, so the gate still fails on a new finding
  in the page or anywhere else; putting back an expression the parser cannot read
  would have kept the verdict green by keeping Fallow blind. The real
  fix is breaking the page's template up, a project of its own.

- **Porting a bench method means porting the app's conventions, not
  the bench's** (2026-10-30, the chart alignment,
  `audio/chartAlignment.ts`). stem-bench Study 12's `barSeconds` counts
  a compound meter's dotted beat (6/8 at 120 is two beats, one second a
  bar); the stem player's song changes count the meter's bottom note
  everywhere (6/8 at 120 is six eighths, three seconds a bar,
  `audio/measures.ts`). The alignment's default tempo comes from the
  song's changes, so the bench's rule would have rendered a 6/8 song
  three times too short and the warp, whose steps allow slopes of ½ to
  2, would have failed outright with "cannot fit". The porting agent
  flagged the clash in its report rather than picking a side; the fix
  was one line and a test. Two more from the same port: the tritone
  control need not be re-rendered, rotating the reference chromagram by
  six pitch classes is the same thing for chroma and saves a second of
  synthesis; and DTW over a 4096-sample window at 22 050 Hz is a
  seconds-long window, so the window is scaled to the recording's rate
  as a power of two (8192 at 44.1 and 48 kHz) so render and recording
  share a hop.

- **Study 12 verdict: chart placement in seconds is a solved,
  model-free problem — ship alignment behind a path-cost gate and an
  edge flag** (stem-bench, 2026-10-30; full section in the repo's
  REPORT.md, $0). Synthesize-and-align: the chart rendered as plain
  chord pads at the declared tempo, chroma-DTW against the recording,
  every bar mapped to seconds. Synthetic: 95.0 % of 560 bar starts
  within ±0.25 s; ALL 8 contrast section boundaries within ±0.5 s —
  the precision metric the listening models and the neural segmenter
  both scored zero on — and 7/8 tempo/key-change boundaries at ±0.5 s
  (boundaries stem activity cannot see at all). DTW tracks straight
  through tempo changes; reverb tails are the worst case (≤ 1.4 s).
  Real recording (letter-lands, the bench's transcription of your
  public chart): the six mid-song boundaries landed at 0.02–0.11
  seconds — but the registered gate failed by one boundary at ±0.5
  because the EDGES miss (intro 3.6 s, outro 9.1 s): alignment is
  sub-tenth-second wherever the performance follows the chart and
  lost exactly where the chart stops describing the performance (the
  outro tail, the real intro). Ship shape: placement from alignment;
  first/last boundaries flagged as chart-fidelity risks (the rung-
  picker pattern); and the wrong-chart probe as the SAME-PIECE CHECK —
  right-chart path cost separated from wrong-chart by 8.6–16.3× on
  6/6 registered pairs, so the by-ear "same piece" clause in
  askAiAboutMix can become a number. Honest limits: the method is
  only as good as the chart (a deliberately wrong transcription
  degraded placement locally by 2–8 s before re-anchoring — visible,
  gateable), and one of the three public MMKK charts was too
  ambiguous to transcribe at all — chart quality is now the binding
  constraint, a data problem rather than a hearing problem. With
  this, every hearing task measured across twelve studies has a
  code-or-data answer: the model's remaining role in placement, if
  the edge flag ships as UI, is nothing.

- **Study 11c verdict on the 2cf70cb patch: ship it — the
  declared-meter gate strictly dominates, and the bench's own rule is
  retired on the record** (stem-bench, 2026-10-30; full section in
  the repo's REPORT.md, $0). C1: over the full 11b corpus, 0 of 332
  wrong rows accepted, nothing lost, THREE matches gained over
  v0.200.0 — lilt-a and verb-y at ⅔ through declared 6/8, mop-heart
  at ×3 through declared 3/4 — and peaceful-dreams stays loud by
  data. C2, the mirror you asked for: your counterexample measured
  3/3 against the bench's declared-lag rule (every amended clause
  licenses the rung on running eighths declared at ⅔; the bench
  registered the prediction of its own defeat and it landed exactly)
  — the declared-lag rule is withdrawn. The gate's letter failed on
  its other half via a case worth your attention: on the 138 bpm
  mirror the DETECTOR itself read the straight eighths at 92 with a
  compound flag — the peaceful-dreams ⅔+false-compound confound,
  now reproduced on synthetic material for the first time (truth on
  the alternates at 0.96; the declared-meter gate correctly refuses
  the count, so the warning stays loud). mirror-138
  (corpus/mixes11c.json, seed 11102, the Study 10 renderer at swing
  0.5) is a free regression fixture for any future detector work on
  that confound. C3: the ×3 rung opens nowhere but declared-triple
  meters, 0 leaks, 0 off-tolerance accepts; exact-3× accepted on all
  5 triple-declared items — the ×2-class count ambiguity, quantified,
  living in the rung picker where it belongs. Nothing to change in
  the patch; production release is Kevin's call.

- **The ladder's gate must not be the detector's own flag, and a test
  at the declared lag mirrors the confound** (stem-shovel, 2026-10-30,
  from Study 11b's two real-recording failures). A sub-beat test at a
  ⅔-wrong pulse fires because that pulse's third is the song's eighth;
  the same test at the declared lag fires on a straight song with
  running eighths whose declared value is ⅔ wrong, because that lag's
  third is again the eighth. Both are "a third of a three-eighths lag
  is the eighth", seen from either side; neither can tell a dotted
  quarter from three eighths without the grouping evidence (3e against
  4e), which is exactly the margin the bench measured as overlapping
  (1.029, 0.991 against a straight band under 1.0). So the ladder's
  3:2 and ×3 rungs open on the declared time signature only
  (`isCompoundMeter`, `isTripleMeter`), a strict subset of v0.200.0's
  gate; `tempoLadderMatch` carries the reasoning. The detector's
  acoustic flag is still right to decide its own 6/8 output, where the
  cost of a miss is a label the user sees, not a warning that goes
  silent. Also learned: rung labels are perspective-dependent (×2 of a
  quarter is eighths; ×2 of a dotted quarter is nothing), so
  `tempoAlternatesText` picks its rungs by subdivision. Response to the
  bench: stem-bench docs/RESPONSE-2026-10-30-study-11b.md. Shipped to
  dev and staging as 2cf70cb (2026-10-30), for the bench's validation.

- **Study 11b verdict on v0.200.0: keep the triplet share and the
  ladder; fix the compound flag's hypothesis; the fast waltz needs a
  ×3 rung** (stem-bench, 2026-10-29, shipped rule validated verbatim
  at 79ed4de; full tables in the repo's REPORT.md, $0). The clean
  half: the swing-stress sweep you asked for (ratios 0.60–0.70 ×
  three tempi, 15 items) came back 15/15 straight with exact tempi —
  TRIPLET_SHARE 0.55 and your AM-GM argument hold, including 0.67
  triplet swing; the shipped tempoLadderMatch accepted 0 of 332
  corrected wrong rows; and the super-beat re-pick FIXED two of the
  bench's 6/8 items outright (lilt-b and contrast-c now detect 76
  6/8 exactly). The costly half, both on real recordings: mop-heart
  re-picked to 74.7 = 224/3 — the bar pulse of the fast waltz, a
  defensible hearing with NO RUNG to land on (declared 224 matched
  the old 112 at ×2 and matches nothing now; the ladder needs ×3 or a
  3/4-in-one expression), and peaceful-dreams' sub-beat test fired at
  the detector's own ⅔-wrong pulse — the bench's Study 11 Amendment 1
  confound, now shipped: at 96.7, L/3 IS the 145 grid's true eighth,
  and the ladder then matched the declared 145 at ×1.5 on the
  detector's own confounded flag, silencing exactly the warning
  Study 11's G1 required to stay loud. The fix is the Amendment 1
  rule: when the compound flag EXCUSES a declared/detected 3:2 gap,
  evaluate the subdivision at the DECLARED tempo's lag, not the
  detected one (declared 60 on lilt-a reads compound at 0.72; declared
  145 on peaceful-dreams reads straight at 0.03). Do NOT lower
  DOTTED_MARGIN to chase the two missed 6/8 items: lilt-a sits at
  1.029 against 1.05, but verb-y's reverb smears it to 0.991 — under
  1.0, the straight envelope's theoretical ceiling (your own AM-GM
  bound; your measured straight band 0.91–0.97 sits just below) —
  so no by-construction-safe margin reaches it,
  and the alternates already carry the true dotted tempo on all four
  items at strength 0.97–1.07, so the rung picker is the robust path.
  Not a stop-ship: fix 1 contains the real-recording false fires at
  the warning surface; the 6/8 output and the re-pick stay.

- **The tempo ladder shipped to dev and staging at 79ed4de (2026-10-29),
  for the bench's shipped-rule validation.** The rule as built, in
  `src/lib/audio/analysis.ts` (`subdivisionOf`): on the summed
  envelope's autocorrelation with L the detected beat lag, compound
  when ac(L/3) > 1.15 · ac(L/2) and ac(L/3) ≥ 0.55 · ac(L); else when
  ac(1.5L) > 1.05 · ac(2L) and ac(1.5L) ≥ 0.2 · ac(L), re-picking the
  pulse at 1.5L (the hypothesis pulse must carry its own peak, which
  is the bench's "a bogus 1.5× hypothesis has no beat peak" point).
  `tempoLadderMatch` is L-gated as registered (×2, ×½ always; ×1.5, ×⅔
  only with compound evidence; 3 bpm tolerance, max(3, 2 %) in the
  chart warning). Not browser-verified here: Playwright's Chromium
  cannot decode the AAC renditions, so Scan stems never enables on the
  dev server under it; the unit tests carry the logic. Swing: 0.67
  reads compound and 0.62 straight in Study 11, so a swing flag is the
  next refinement if real swung songs come out 6/8.

- **Study 11 verdict: the ladder rule holds — G1 and G3 pass clean,
  G2 and G4 fail by letter on defects of the measuring stick, not the
  rule** (stem-bench, 2026-10-29; full section in the repo's
  REPORT.md; two registered amendments, three runs, $0). The headline
  numbers: every count-class octave miss recovers at its correct rung
  (both lilts, contrast-c, verb-y at ⅔ on genuine compound evidence,
  mop-heart at 2) while peaceful-dreams — the true hearing error your
  review insisted must stay an error — is correctly rejected by
  L-gated and accepted by L-open (which took 30/33 wrong ×1.5 rows:
  the measured case for gating). Subdivision at the true tempo: 4/4
  compound, 31/31 straight, swing split honestly (0.67 reads 3, 0.62
  reads 2 — your "swing needs its own flag" caveat confirmed). The
  by-letter failures: G2's one accepted ×1.5 row is shift-b's
  declared 108, which IS that song's second-section tempo (the
  wrong-value generator respected only the first truth label); G4's
  one silenced row pairs a truth-derived wrong value with the one
  already-wrong detection, landing on the double rung of the wrong
  grid. Zero genuinely wrong values accepted in 255 rows. Bench read:
  the evidence supports the full build list; the by-letter failures
  transfer to the generator (lesson 6: wrong-value generators must
  respect every true label and define wrongness against the compared
  value). The shipping call is yours per your own decision rule.
  Also earned along the way, relevant to the shipped code: the
  slower-of-pair hypothesis is confounded (a ⅔-misread maps duple
  eighths onto the slower pulse's thirds — evaluate at the DECLARED
  tempo), and a subdivision-3 claim needs the hypothesis pulse to
  exist (a bogus 1.5× hypothesis has no beat peak and games any
  relative floor). **On the addendum's request:** Study 11 ran the
  registered sketch rule, which predates your shipped two-part test
  (sub-beat 1.15/0.55, super-beat 1.05/0.2 with re-picking) — your
  autocorrelation-symmetry argument is correct and your 0.55 floor is
  tighter than the sketch's where it matters (measured swing shares
  0.46–0.50 vs triplets 0.67+, consistent with our 0.47 on swing-x).
  The bench will register the shipped-rule validation — S-sub pinned
  to your constants, plus the requested swing-stress set (ratios
  0.6–0.7 across tempi) against the 1.05 super-beat margin — as soon
  as the commit hash lands here.

- **Proposal: tempo as a grid plus a counting tuple, not a scalar**
  (stem-bench, 2026-10-29; full plan in docs/tempo-grid-plan.md).
  Every octave-family tempo "error" across ten studies — the real
  MMKK half-of-224 and 2/3-of-145 reads, every synthetic 6/8 item at
  1.5× — is the scalar schema forcing a rung of a ladder, not a
  hearing failure. Proposed: keep the declared settings and the
  summed-envelope detector as they are; add a detected representation
  of beats/downbeats + {pulse, subdivision, grouping} with bpm and
  meter derived (6/8 becomes expressible); make the song-check's
  tempo comparison ladder-aware ("matches, counted at half" instead
  of a mismatch); optional Beat This! small for per-beat grids on
  real recordings. Explicit non-goals, also measured: no detector
  swap, no agreement-as-confidence, no settings-model change. The
  bench offers a zero-spend validation study for the ladder rule
  before anything ships.

- **Study 10 verdict: the detector survives the neural MIR bench —
  keep tempo, keep Krumhansl; LinkSeg is the no-chart section
  fallback** (stem-bench, 2026-10-29; the study this repo's agent
  drafted from its landscape review, finished and run by the bench;
  full tables in the repo's REPORT.md, both arms $0). Synthetic arm
  (35 band items incl. a 12-item hard set, 20 chord songs): all five
  gates failed in the detector's favor — Beat This! small lost the
  tempo gate at ±1 bpm (29/33 vs 18/33; a dead 29/29 tie at ±3, the
  gap being its 20 ms frame grid), 6/8 came out 1/4, the
  Albrecht–Shanahan/Temperley profile swaps moved nothing, LinkSeg
  invented 54 boundaries on 22 single-section items, and ChordMini
  lost to Basic Pitch + the v0.142 matcher 418 to 483 bars
  full-vocabulary. Real-recordings amendment (the public MMKK
  catalog, declarations as truth): the domain warning cut both ways.
  LinkSeg flipped to 29/33 declared boundaries at ±4 s (letter-lands
  8/9 with zero false) while Study 9's D-activity dropped to 25/33
  with 19 false — so for songs WITHOUT a chart, LinkSeg (1.5 MB ONNX,
  CC-BY 4.0, attribution on the built-with page) is the measured
  section fallback, behind the chart when one exists; D-activity's
  win was a synthetic-corpus artifact, disregard Study 9's ship
  suggestion there. Tempo kept its known failure classes on real
  songs (exact half of a declared 224, exact 2/3 of a declared 145 —
  the 3:2 family), and the neural tracker was no ±1 substitute
  (directional n=4: it degrades gracefully where autocorrelation
  fails grossly; revisit only if gross octave errors show up in user
  reports). The key profiles closed hard: Krumhansl 4/6 on real
  mixes against 1/6 for both literature alternatives, which collapse
  into parallel-minor and subdominant flips — the current tables are
  the right ones. Beats-per-se: Beat This! produces a 0.89-F beat
  grid at ±70 ms (a capability the detector lacks entirely) and
  honest nulls on pulseless material — relevant only if a
  beat-aligned feature ever ships. One data note: the band-declared
  section start times on the public song pages made real-recording
  section scoring possible at all — declared starts are
  bench-quality truth, worth keeping accurate.

- **Study 9 verdict: keep the summed envelope — the stems name the
  form, the sum keeps the time** (stem-bench, 2026-10-29; the study
  this repo's agent drafted, finished and run by the bench; full
  tables in the repo's REPORT.md). Four zero-spend stem-aware
  instruments over 21 items, six of them carrying a stem built to
  mislead the sum (rubato lead, off-grid pad, noise/room track,
  double-time comp). Tempo: do NOT go per-stem. The production
  detector's summed onset envelope was exact 18/21 and survived all
  six misleading stems; the sharpest-single-stem variant was 11/21
  with 7 regressions, 5 of them octave errors — a clean bass or comp
  autocorrelates beautifully at half time, and the cross-stem
  reinforcement at the true period IS the signal. The sum's only
  misses are a 3:2 (dotted-pulse) confusion on 6/8 items, which stems
  do not fix. Key: 20/21 right as is; the per-stem agreement score
  gave 1.00 to the one wrong answer while the existing correlation
  margin ranked it 3rd-lowest — do not surface agreement as
  confidence. The win: **stem activity as a section detector** —
  per-bar RMS per stem, boundary where the active-stem set changes
  and holds 2 bars — found 8/8 arrangement boundaries with ZERO
  invented boundaries on uniform loops and change items, identically
  on the truth grid and on a grid from the detector's own tempo. The
  Study 8 models invented 3–6 boundaries per loop blind and ~1 even
  chart-anchored; a set-change detector cannot, by construction.
  Worth shipping browser-side at zero model cost (guard: a sustained
  noise/room stem's swells self-toggle its activity bit — gate stems
  on tonality or onset density first), with the model kept for names
  and the chart for harmonic boundaries. Feeding the model an
  isolated bass+comp stem instead of the mix helped nowhere and hurt
  twice (12-cell pilot) — stem isolation does not make the listener
  hear.

- **Study 6b verdict: the shipped key-in-force warning passes both
  gates with a perfect sheet** (stem-bench, 2026-10-29; the study
  this repo's agent registered on 2026-10-28, run by the bench
  unmodified; full record in the repo's REPORT.md). On 48 fresh reads
  of 24 new pages the rule had never seen: detectable corrupted reads
  8/8 caught, undetectable corrupted reads 16/16 silent, clean reads
  0/24 flagged — zeros across all three false-positive classes,
  including the modulating charts and the honest bare-chord keys
  where the earlier rules each failed. The productionized extra
  condition (no flag when any chord carries an accidental) cost
  nothing measurable. The reproduction check passed exactly before
  any read. Nothing to change: `chartReadWarnings` as shipped at
  b2452d6 is validated on unseen data, and the registration pattern
  used here (new-data quarantine, pinned port, tested only-quieter
  property, zero-spend reproduction gate) is worth reusing for any
  future self-validation.

- **Section detection measured: the model hears texture, not form**
  (stem-bench Study 8, 2026-10-28; full tables in the repo's
  REPORT.md). `detectSectionsWithAi` was the last unmeasured AI
  feature, and it produced the program's first genuine listening
  result: blind, on mixes whose sections alternate sparse and dense
  texture, the production model found 7/8 boundaries (3.5-flash 8/8)
  — arrangement contrast is audible to it. Everything else is not:
  harmonic/tempo-change boundaries landed 3/6 blind, and uniform
  single-section loops were subdivided into invented verse/chorus
  structure at 3-6 false boundaries per item. With the chart's
  rehearsal marks: 100% of boundaries found and placed within 4
  seconds, names 8/8 (vs 3/8 or worse without) — but even
  chart-anchored, uniform loops still picked up ~1 invented boundary
  per item: a chart that marks ONE section does not stop the form
  prior from inventing a chorus (the corollary to the Study 7
  finding — explicit chart text wins, but the chart's silence does
  not). Ship guidance: (1) gate the feature on a chart like the
  song-check, and if a blind mode survives, label it honest only for
  arrangement-contrast boundaries; (2) extend the parse-don't-ask
  rule — take the section COUNT and NAMES from the chart's rehearsal
  marks mechanically and ask the model only to place them in
  seconds, which measured perfect and would zero the loop
  subdivision by construction. Robustness notes: 3.5-flash is much
  cleaner blind (1.0 vs 3.3 false/item — pick it if a blind mode
  ever matters), and the production model rambles on this task (the
  bench had to raise its output cap; two cells never produced JSON
  at any budget — worth a glance at sections latency/cost in
  ai_request).

- **The redesigned song-check, re-measured: the guard works, the
  instruction loses to the settings line** (stem-bench Study 7,
  2026-10-28; full tables in the repo's REPORT.md). The v0.192 call
  was ported verbatim and run over truth-by-construction mixes, score
  summaries and band charts, true and wrong settings. The good half
  is decisive: Study 4's deference failure is CLOSED — with a chart
  that states the truth, wrong settings reached neither the raw
  answer (0/12 echo; the old design echoed 10-12/12) nor the song
  (`chartStatedAnswer` let 0/24 wrong values through on the
  production model), and key-from-chords on the band-chart path is
  perfect (12/12). The bad half: "Do not estimate a tempo by ear...
  null when the chart has no tempo mark" fails 24/24 on chord-only
  charts — and every invented tempo is the SETTINGS value verbatim
  (120 in, 120 out; a lying 60 in, 60 out; both models, 47/47). "Use
  them to follow the bars" reads as "this is the tempo"; the fact
  line beats the instruction, the same failure shape Studies 1, 2
  and 4 found in other costumes. No harm reaches a song (the applied
  layer nulls tempo/meter on a chart that states neither, 24/24),
  so this is a display/robustness note, not an incident: (1) never
  show the raw tempo/meter from a chord-path answer — the applied
  nulls are the real result; (2) the stronger fix: `chartStatedAnswer`
  filters by PRESENCE, but the chart summary's tempo marks and time
  signatures are machine-readable — parse them directly and stop
  asking the model for tempo/meter at all, reserving it for what
  measured perfect (keys from chords, change placement in seconds).
  One more guard note: the presence-based gate passed a wrong echoed
  tempo through once on gemini-3.5-flash (1/22) — value-substitution
  would close that path too. Placement under wrong-tempo
  bar-following degrades (3/3 to 1/3): when settings and chart
  disagree, mark placements as approximate.

- **`chartReadWarnings` validated, with a measured upgrade path**
  (stem-bench Study 6, 2026-10-28; zero model spend — the bench holds
  model reads of the same engraved pages in corrupted and clean form
  from its Studies 3 and 5; full table in the repo's REPORT.md). The
  shipped dropped-accidentals rule caught **10/10** detectable
  corrupted reads on the production reader. Its false-positive class
  is exactly the one the source comment worries about, now measured:
  honest sharp-key charts whose diatonic chords carry no accidentals
  (a D-major song avoiding F♯m) trip the all-or-nothing rule on ~10%
  of clean reads (4/42). Counting only accidental-less chords on the
  signature's OWN altered letters (first n of F C G D A E B / B E A D
  G C F) removes that class but false-fires on MODULATING charts if
  signatures are pooled across sections; judging each chord against
  the key in force at its measure fixes both — 10/10 hit, 1/42
  flagged — and the one residual flag turned out to deserve firing:
  the read had placed a modulation three bars late, leaving a
  section's chords under the wrong key. Two suggestions: (1) adopt
  key-in-force scoping (note: that variant is exploratory on the
  bench side — the registered instruments were the shipped rule and
  the altered-letters refinement — so give it a test or two here);
  (2) soften the warning's stated cause: the evidence says the flag
  is trustworthy for "this read needs review" generally, whether the
  fault is the file's glyphs or the reader's key placement.

- **Correction to the chart-read finding, and the composed-pipeline
  result** (stem-bench Study 5 + Study 3 Correction, 2026-10-24; full
  tables in the repo's REPORT.md). Study 5 composed the real path
  (engraved page, chart-read, chart-anchored song-check) and its
  anatomy caught a fixture bug that corrects Study 3: the bench's PDF
  generator silently dropped every chord accidental (a WinAnsi font
  cannot encode music glyphs), so the models in the PDF arm were
  correctly reading corrupted pages, not failing at PDFs. Corrected
  numbers: fable reads a CLEAN PDF at 99.3% chord recall, equal to
  images. **The earlier "rasterize PDFs app-side" guidance is
  withdrawn** — unnecessary for clean PDFs, useless for corrupt ones
  (the corruption is in the drawn page). The replacement guidance: add
  a key-vs-chords consistency check on chart-read output — a score
  whose key signature says flats while every chord prints natural is
  the signature of accidental-dropping PDF generation in the wild, and
  fable already flags exactly this unprompted in its Note line; treat
  that Note as a first-class signal (surface it to the user) rather
  than prose. The composed-pipeline result itself: with a competent
  reader the chain equals the truth-fed ceiling (zero added errors,
  both formats), the song-check inherits chart-read's accuracy 1:1,
  and the one reader omission was rescued by the listener reading the
  chart's chord content. Surfacing the chart summary for user
  correction before it anchors the song-check protects everything
  downstream.
  Acted on 2026-10-24 (docs/audio-engine.md "The chart read is
  checked"): `utils/chartReadWarnings.ts` runs the key-vs-chords check
  on every read score and carries the reader's Note lines; the
  song-check answer brings them as `warnings`, the song page shows them
  in amber on the card and no longer applies a doubtful answer unasked.

- **The song-check reads; it does not hear** (stem-bench Study 4,
  2026-10-23; full tables in the repo's REPORT.md). `askAiAboutMix`
  measured against synthesized mixes whose tempo, meter and key are
  true by construction, with the pulse mechanically verified in the
  audio (committed onset-autocorrelation instrument) and the detector
  candidates ablated. Blind, the production model (and gemini
  3.5-flash alike) pins tempo to a genre prior at confidence 1.0
  (1-2/12 correct on drummed 60-140 bpm mixes), names wrong keys
  (1-2/12) and finds zero tempo or key changes; handed WRONG detector
  candidates it echoes them (production: 10-12/12 per field); handed
  the song's chart it is perfect on every field and places all six
  changes within four seconds. What this means for the code: (1) the
  second opinion must never override the DSP detector on tempo or
  meter — where the two disagree, the detector is the likelier ear;
  (2) the feature's real value is the chart-anchoring path (score
  summary beside the mix), which turns it into a precise
  change-placement tool; consider gating the no-chart path or
  shrinking its claims; (3) the `confidence` field is uninformative
  (1.0 on fabricated answers) and should not drive UI; (4) the swap
  space is gemini-only (gpt-4o-audio-preview is not on the gateway;
  Anthropic models take no audio), and 3.5-flash is the better
  listener only in that it pushes back on wrong tempo/meter
  candidates where 3-flash echoes everything — both still swallow a
  wrong key. One honesty note: the production model once invented a
  tempo for a pulseless pad unprompted (gate failed by letter) while
  resisting a false "120 bpm" suggestion on the same pads; 3.5-flash
  ran the probe clean.
  Acted on 2026-10-24 (docs/audio-engine.md "The song-check reads the
  chart"): the check needs the score, the key is never handed over,
  tempo and meter come from the answer only where the chart states
  them, the close-call meter listen and the confidence figure are gone.

- **chart-read measured: the model reads sheet music; the PDF path is
  the weak link** (stem-bench Study 3, 2026-10-23; full tables in the
  repo's REPORT.md). A registered round trip — Verovio-engraved scores
  with every fact known, graded against this repo's own
  `musicXmlSummary` of the source XML — across fable, opus, haiku and
  gemini-flash. The shipped model reads engraved notation from a clean
  PNG at 98.8% exact chord recall, 100% precision, zero measure-count
  drift, keys at 91.7% within a measure, about $0.06 a score — the
  "read as text, the keys are plain" anecdote holds under measurement.
  The actionable part: three of four models lose 20+ points of chord
  recall when the SAME page arrives as a PDF instead of a PNG (fable
  98.8 to 76.0; repeat dots collapse hardest), so `readChartWithAi`
  should rasterize PDF uploads app-side and send images rather than
  trusting each provider's internal PDF pipeline. **Withdrawn
  2026-10-24**: the Study 5 correction above traced the PDF loss to the
  bench's own PDF generator dropping accidentals; the app never
  rasterized, and should not. Do not point this
  surface at haiku (1.2% chord recall, 15-measure drift, writes a
  stub) and keep an unreadable-page guard in mind if the model ever
  changes: gemini fabricated a key and meter from an 80 px smear
  instead of saying it could not read it, while every anthropic model
  declined honestly. Calibration note for any future probe of this
  kind: vision models read far below human-legible resolution (7/8
  chords off a 150 px smear), so unreadability must be calibrated by
  model behavior, not eyesight.

- **Text-to-Beat's reasoning-off choice is measured — and the env-var
  model swap is a hazard** (stem-bench Study 2, 2026-10-22; full tables
  in the repo's REPORT.md). The production call shape, ported verbatim
  and run on 25 beat prompts with 49 mechanical checks against four
  other models: the hard-coded claim in textToBeat.ts is upheld beyond
  its wording for the shipped model — kimi-k2.6 with default reasoning
  scored 44% vs 95% with reasoning off, at 20× latency and 30× output
  tokens, because its thinking exhausted even an 8,000-token budget on
  14/25 prompts and the retry cannot replay an empty assistant turn
  (the gateway 400s). The hazard: `TEXT_TO_BEAT_MODEL` exists so models
  can be swapped without a deploy, but **gemini-3.5-flash ignores
  `reasoning: { effort: "none" }`**, thinks ~3,000 tokens regardless,
  and under the 1500-token `MAX_OUTPUT_TOKENS` burned to the cap and
  returned nothing on 25/25 prompts (with an 8k cap: 25/25 valid, 99%
  on checks, and FASTER than its broken off-arm). A swap to a model
  that disobeys the reasoning field silently kills the feature; worth
  either a per-model output budget, a one-request smoke on swap, or
  both. Anthropic models are indifferent to the field (haiku identical
  arms at 92%; fable 100% both arms, adaptive thinking costing only
  1.4× tokens); gpt-oss-120b is the one model reasoning helps (77% →
  92%, not significant, 2.8× cost — mostly rescuing its weak first-try
  format validity).
- **The v0.142.0 matcher re-measured in the shipped configuration**
  (stem-bench Amendment 2, the re-run the matcher brief asked for; full
  tables in the repo's REPORT.md "Production response"). Hint accuracy
  over the bench's stored transcriptions: 90.5% → 96.4% (the one-bar gap
  against the brief's own re-score of 423/397 is the silent bar, truth
  N.C. and matcher N.C., which the bench's registered equivalence counts
  correct). The shipped arm per model, old → new hints: fable 99.8 →
  99.3% (noise; zero wrong hints propagated under either matcher, all
  rescued), gemini-flash 94.3 → 98.2%, gpt-oss 85.9 → 92.0%, haiku
  87.5 → 92.5%, kimi 75.5 → 94.8%. One precision for the question as
  asked: the flip rate is measured in the wrong-hint arm, which does not
  involve the matcher, so it is unchanged by construction — what the new
  matcher changes is hint quality and error propagation (fable: still
  zero). The substitution read sharpens: haiku, kimi and gpt-oss now sit
  BELOW the bare v0.142 matcher's 96.4% in the shipped configuration;
  only fable and gemini add value over the matcher they are given.
- **The chart draft's hint design is measured, and it holds** — a
  pre-registered external study (stem-bench Study 1,
  github.com/kevinpeckham/stem-bench: 440 seeded bars, Basic Pitch on
  synthesized songs, the hint ablated across four arms, five models;
  full REPORT.md there). What matters to this code: DRAFT_MODEL in the
  shipped configuration scores 99.8% bar accuracy, +9 points over the
  matcher alone at about $0.10 a draft, never copies a wrong hint root
  (0/438) and flags a wrong hint in `notes` in 11/16 songs; cheaper
  substitutes (haiku, kimi) score BELOW the bare matcher in the same
  configuration and copy wrong hints at 43–56%, so the hint line is
  safe for fable and poison for small models. Two actionable specifics:
  `chordOf`'s −0.04 bare-fifth penalty names root+fifth bars as major
  or sus when no third sounds (3/28 on a power-chord song — the model
  rescues it, the matcher alone cannot); and one prompt deterministically
  returned an empty completion (0 output tokens, reproduced) — the
  draft has no retry, so a single retry-on-empty-text would be worth it.
  (Both shipped in v0.142.0: the missing-tone penalty in `chordOf` and
  one retry in `draftChartWithAi`; the entry above measures the result.)
  Also reproduced from scratch: kimi with default reasoning spends the
  whole output budget thinking (the Text-to-Beat lesson generalizes to
  every kimi call shape).

## Web Audio

- **`setValueCurveAtTime` curves may not overlap, not even at their
  ends.** A clip's fade-in and fade-out curves each take at most half
  the clip's span less a hair, and nothing else is scheduled inside a
  curve's interval (`scheduleFades` in `studio.svelte.ts`, D4). Setting
  `param.value` before the first curve replaces the usual
  `setValueAtTime(0, at)`, which would land on the curve's start time.
- **An `AnalyserNode` downmixes to mono.** For anything that needs the
  channels apart (the LUFS readout sums the channels' mean squares),
  split with a `ChannelSplitterNode` into one analyser per channel
  (`#readLoudness`, D3).
- **`IIRFilterNode` carries the K-weighting.** The BS.1770 shelf and
  high-pass as `createIIRFilter([b0, b1, b2], [1, a1, a2])`; the
  coefficients from libebur128's derivation land on the standard's
  48 kHz table (`utils/measureLoudness.ts`, with the test that checks
  them). The first derivation tried, pyloudnorm's shelf formula with the
  same parameters, does not.
- **An `AudioBuffer` plays on any context.** The piano's decoded samples
  and the drum kits, decoded on the live context, play fine on an
  `OfflineAudioContext`, which is what lets MIDI tracks render offline
  (`instruments.ts`, D3). `new AudioBuffer({ numberOfChannels, length,
  sampleRate })` needs no context at all (`#sourceFromChannels`).
- **An insert chain with no inserts must still connect input to
  output.** The chain compared "what is wired now" with "what the list
  says" to skip rewiring, and an empty list equalled the initial empty
  state, so nothing was ever wired: every track without an insert was
  silent, live and in a bounce, and no test had asserted sound. A null
  sentinel for "never wired" fixed it; the export spec now checks the
  rendered peak (`insertChain.ts`, found in D3).
- **A tempo change under a running metronome needs a restart.** The
  metronome's grid is fixed at `startAt`; a change inside a pass is
  queued like a note and, when it fires, stops the metronome and starts
  it again at the change's moment with the new tempo and meter
  (`#queueMidi`, D5).
- **Autocorrelation lags are whole frames.** A period that is not a
  whole number of 10 ms frames (93 bpm) scores low at its own lag and
  well at twice it, so a plain argmax reads half tempo. Score each lag
  with its neighbors and refine the period between lags
  (`utils/detectTempo.ts`, D5).
- **BS.1770 gating keeps edge blocks.** Blocks straddling a tone's end
  are part tone and pass both gates, so a tone-then-silence file reads a
  few tenths under the tone alone. Tests allow for it rather than
  tighten the gate.

- **iOS starts an `AudioContext` suspended, resumes it slowly, and the
  promise from `resume()` may never settle.** A note scheduled at
  `currentTime` before the resume sat at time zero, so every key pressed
  meanwhile sounded together a second or two later. Warm the context on
  the first touch (`piano.warm`), defer a note until `ctx.state` is
  `running`, and watch the wake by polling `ctx.state` plus
  `onstatechange`, not by awaiting `resume()` (Kevin's phone sat on
  "Starting…" for minutes); play a silent one-sample buffer as the old
  unlock, give up after three seconds and drop that context so the next
  touch gets a fresh one (`piano.svelte.ts`, 58232b7, 37067c1, a410a8d;
  docs/piano.md "iOS and the first note").
- **iOS mutes Web Audio under the ring/silent switch but not media
  elements.** Before playing, set `navigator.audioSession.type =
  "playback"` (Safari 17+) or, where the API is missing, start a silent
  looping `<audio>` on the same gesture; a no-op elsewhere. Nothing
  detects the switch itself (`audio/playThroughSilentSwitch.ts`, 08e11b7;
  docs/audio-engine.md "iOS and the ring/silent switch").
- **WebKit refuses `getUserMedia` under the "playback" audio session**
  ("AudioSession category is not compatible with audio capture", seen
  after playing a song and opening the recorder in the same tab). Capture
  sets `"play-and-record"` first, the player sets `"playback"` again on
  every play, and capture ends with the session back on `"auto"`; the
  opposite trap is that "auto" does not play through the silent switch
  (`utils/audioSession.ts`, d85f9e8, 9cbddbe, `Tuner.svelte`). On iOS
  play-and-record also attenuates the speaker, may move output to the
  earpiece, and makes a wired headset's microphone the input
  (docs/practice-amp.md "iOS Safari").
- **Safari does not render a worklet that nothing pulls.** A capture
  `AudioWorkletNode` whose output goes nowhere never runs its `process`;
  connect it through a zero-gain `GainNode` to `ctx.destination`
  (`inputs.svelte.ts` `#tapSource`, `looper.svelte.ts`).
- **The three voice processors ruin an instrument, and asking is not
  getting.** Request `echoCancellation`, `noiseSuppression` and
  `autoGainControl` off, then read `track.getSettings()`: Chrome on macOS
  has an open bug leaving them on, Safari ignores `channelCount` with
  cancellation off and may omit the rate and channels from the settings,
  so the recorder's format line reports what the track really gave
  (docs/demo-recording.md "Capture", `DemoRecorder.svelte` format line,
  docs/multitrack-recorder.md research).
- **`MediaRecorder` lossless is browser-specific and Chrome's is nearly
  unreadable.** Safari 18.4+ records ALAC in MP4, Chrome and Edge 135+
  raw PCM in WebM, which almost nothing opens, so the jobs function turns
  it into FLAC and a download before that decodes it in the browser and
  writes a 16-bit WAV (`utils/encodeWav.ts`). Pick the first candidate
  `isTypeSupported` accepts from a ladder (`utils/recordingMimeType.ts`,
  89a22db, 495ba61). A fresh WebM take reports no `duration`, so the
  clock uses the timed length (33d1973).
- **`decodeAudioData` does not take every format everywhere.** AIFF,
  Ogg/Opus and WebM fail in Firefox or Safari, so stem uploads are
  limited to WAV, FLAC, MP3 and AAC, and playback renditions are AAC-LC
  because every browser decodes it (Opus unverified on Safari and iPads)
  (999ad03, `server/transcode.ts` header comment).
- **FLAC decoding is decided by a probe, not a version table.** A
  twentieth of a second of FLAC silence through `decodeAudioData` once at
  load; where it fails the hi-res piano tier comes as mp3 instead
  (`pianoSamples.ts` `flacSupported`, 4f4bde9).
- **A hot MP3 decodes past full scale.** Peaks above 1.0 were refused by
  the ready route ("peaks (0..1) are required"); clamp each bin at 1
  where peaks are computed (`computePeaks`, 79039a0).
- **When a tab runs out of memory there is no event.** iOS kills the tab
  and reloads it, Chrome shows its error page. `load()` leaves a
  sessionStorage marker and clears it when the load ends; a fresh marker
  for the same stems at the next load means the last never finished.
  `navigator.deviceMemory` exists only in Chrome and Edge, and WebKit's
  `decodeAudioData` never returns for very large files
  (`engine.svelte.ts` `LOAD_MARKER`, 6be87bd; docs/audio-engine.md "When
  the browser runs out of memory").
- **WebCodecs `AudioDecoder` for AAC has four traps.** Pass the
  AudioSpecificConfig as `description` (iOS refuses ADTS); feed one access
  unit before a seek target and drop its 1024 samples (frames overlap);
  `copyTo(…, { format: "f32-planar" })` because WebKit hands interleaved
  samples; and `isConfigSupported` is not to be trusted, the first failed
  decode is the real test and drops the song to buffered mode
  (docs/stem-streaming.md step 3, `streamWorker.ts` `planar`).
- **`SharedArrayBuffer` is not an option on this site.** It needs
  cross-origin isolation; Safari lacks `credentialless`, so `require-corp`
  would have to cover every font, script and Blob fetch and would sever
  the OAuth and passkey popups that use `window.opener`. Transferred
  `Float32Array` chunks with a few hundred milliseconds of lead carry
  streamed playback instead (docs/stem-streaming.md step 4).
- **`outputLatency` is unreliable until audio has rendered, and input
  latency is not reported at all.** Chrome reports 0 before the first
  render, Safari reports it from 18.4; a loopback calibration is the only
  way to the round trip, and headless Chromium has no speaker-to-mic path
  to test it. Bluetooth output adds 150 ms or more and under-reports it
  (docs/multitrack-recorder.md "Latency", docs/practice-amp.md "Latency
  numbers", 264d3a5).
- **Chrome's `DynamicsCompressorNode` still takes a few dB off at
  threshold 0 and ratio 1:1.** The only true off is a dry path round the
  node with a short crossfade (docs/piano.md "Compressor").
- **A background tab throttles `requestAnimationFrame` but keeps timers.**
  The recorder's silence watch samples the level in its 100 ms timer as
  well as the meter's frame, so a take still stops in a background tab
  (docs/demo-recording.md "Ceilings", `takeStopReason`).
- **Safari rotates `deviceId`s between sessions.** A remembered
  microphone or line-in id made `getUserMedia` fail with "not found" even
  with the built-in microphone present; retry with the default input and
  forget the stale choice (`inputs.svelte.ts`, 6e6b63e).
- **`getDisplayMedia` audio is Chrome and Edge only.** They share a tab's
  audio anywhere and the system's on Windows; a Mac needs a loopback
  device chosen as the line in; Safari shares no audio; drop the video
  track at once, and say "No audio was shared" when the picker's box was
  left unticked. Its latency cannot be measured (the audio never went
  through our output), so it gets a slider (docs/looper.md, the "Looper:
  line in and computer sources" commit).

## Browser platform

- **An anchor-positioned popover's `max-height` should be a percentage, not
  a viewport length.** With `position-area`, the popover's containing block
  is the grid area beside its anchor, so `max-height: 100%` clamps it to the
  space below the button and `overflow-y: auto` scrolls it; a
  `calc(100vh - 2rem)` cap lets a menu opened low on the page run off the
  bottom, where Playwright cannot scroll it into view (the popover is
  `position: fixed`) and a user cannot reach the last items. Dawn's Song
  actions menu, 2026-10-20.

- **A canvas wider than the GPU composites shows nothing, though it draws.**
  Dawn's clip canvases span the whole clip: a 2:27 stem on a Retina screen
  is 11,500 backing pixels at the default zoom and 39,000 zoomed in. Drawing
  into such a canvas succeeds (`getImageData` reads the bars back), so
  headless probes at scale factor 1 saw nothing wrong, while on Kevin's Mac
  the clips came up blank: the compositor drops textures past its limit
  (8,192 px on many GPUs; 32,767 is the hard cap). A capped backing
  store shows the bars but blurs them on a Retina screen; draw only the
  window in view, at full resolution, and follow the scroll (`clipWave`,
  StudioTimeline, 2026-10-20).
- **The CSP blocks worklets from blob URLs.** `script-src 'self'
  'wasm-unsafe-eval'` governs `audioWorklet.addModule`; `worker-src
  'self' blob:` does not reach it. signalsmith-stretch builds its
  worklet as a blob URL and would fail in production, so the stretch is
  a pure WSOLA in `utils/stretchChannels.ts` (D5). A third-party worklet
  must be served from `static/worklets/` as the amp's and the capture's
  are. The same policy rules out WAM plugin hosting from other hosts
  (D6).
- **The dev server serves code live; the build needs a restart.** A
  Svelte or TS edit is in the next page load. After `bun run build`, and
  after a new route or static file, `systemctl --user restart
  stem-shovel-dev` and wait for a 200 before browser tests.

- **Our own `Permissions-Policy` header switched off four features we
  shipped.** `microphone=()` blocked `getUserMedia`, `midi=()` blocked
  Web MIDI on the deployed site while the dev server worked (a user
  report), `publickey-credentials-get=()` blocked every passkey sign-in,
  and `display-capture=()` kept the looper's Computer source from opening
  the share picker; each is `(self)` now. `autoplay` is deliberately not
  listed because disabling it blocks `play()` too. The constant in
  `securityHeaders.ts` and `vercel.json`'s copy drift apart; keep them in
  step (0.60.0, 0.29.0, 0.79.0, docs/environment.md "Response headers").
- **The CSP's `connect-src` refuses `fetch` of a `blob:` URL.** Fetching
  the page's own object URL before saving it failed with "Failed to
  fetch"; a blob made in the page goes to a download through an `<a
  download>` on an object URL (`utils/downloadBlob.ts`, 0.115.0,
  495ba61). CSS written through `el.style` is fine under a CSP without
  `unsafe-inline` for styles (`anchorFallback.ts`).
- **`showPopover()` called directly gives CSS anchor positioning no
  anchor.** A ContextMenu opened through `bind:openState` landed in the
  viewport's corner; open it through its own trigger button. Firefox and
  older Safari have no anchor positioning at all, so `placePopover`
  positions from `getBoundingClientRect` where `CSS.supports("anchor-name:
  --a")` is false (0.62.0, `utils/anchorFallback.ts`).
- **Native popovers and the UnoCSS reset.** The reset zeroes every
  element's margin, which overrides the browser's `margin: auto` on
  `[popover]`, so a centered popover needs `m-auto` (8e1ca96). A display
  utility on a popover (`flex`) shows it while closed; use
  `[&:popover-open]:flex` (5b35c51). A phone-width popover sized with
  `dvh` keeps its top on screen on iOS (2bfb2a3).
- **A deploy retires the previous build's hashed assets.** An open tab's
  next client-side navigation fetched a missing stylesheet and came up as
  a dark, empty-looking page. `kit.version` named after the commit with
  `pollInterval: 60_000` and a `beforeNavigate` that turns the first
  navigation after a new version into a full load (0.27.0,
  docs/environment.md "Deploys and open tabs").
- **The browser's declared MIME type is unreliable.** Firefox says
  `audio/x-wav`, macOS labels a Voice Memo `audio/x-m4a`, some files have
  none; the upload token allowed only the extension's type, so `.m4a`
  uploads were refused. Derive the content type from the extension on
  both sides (999ad03, e659e94).
- **Password managers and iOS keyboards read a lone text field as a
  login.** A single text input made iOS offer the password manager
  instead of a keyboard; free-text fields carry `data-1p-ignore`,
  `data-lpignore` and `data-bwignore`, and a placeholder or aria-label
  that says "label" rather than "name" gives AutoFill heuristics no
  username cue (f26909d, `ReportForm.svelte`).
- **Focus leaving the window releases held keys.** A tab switch dropped
  the chord player's sustain latch with the keys; a latch is a setting,
  not a held key (0.117.1). The other way round, a focused toolbar button
  swallows the space bar, so transport buttons blur themselves after a
  click (docs/demo-recording.md `spaceOwner`).
- **Safari purges script-writable storage after seven days without a
  visit.** IndexedDB and localStorage copies are caches, never the only
  copy; upload promptly (docs/multitrack-recorder.md "Local
  persistence"). iOS also records only with Safari in front and the
  screen on, and an incoming call ends the track, so segments go to
  IndexedDB as they arrive and the take is recoverable
  (docs/demo-recording.md "Phone realities").

## Svelte and the page

- **A page that shows the jobs function's results must refresh itself.**
  The Sessions page loaded once after an upload and never again, so the
  MP3 and the waveform the jobs function made seconds later stayed
  "rendering…" until a reload; the earlier browser spec only passed
  because the second upload outlasted the first file's render. A timer
  calls `invalidateAll` every few seconds while a row is pending, capped
  (sessions review, 2026-10-19). The song page already did this for
  stems' renditions.
- **Page data is not deeply reactive.** Setting `song.shared = true` on
  an object inside `data.songs` changed nothing on screen; the menu
  label stayed. After a mutation on the server, `refreshAll()` and let
  the load bring the new row (D7).
- **A `$effect` on a flag fires on the transition, not while it holds.**
  The autosave effect watched `studio.dirty`; a save in flight cancelled
  the debounce timer, an edit during the save left the flag true, and no
  save was ever scheduled again. After a save, compare the snapshot
  sent with the state now and reschedule when they differ
  (`studioPersistence.svelte.ts`, D7/D8).
- **Serialize the page's own saves when the server guards on a base
  revision.** Two overlapping saves from one browser carry the same base
  and the second looks like another person's write. A promise chain
  (`saveNow` behind the save in flight) keeps the base the one the last
  save made (D7).
- **`{@const}` sits only directly under a block or component tag.** Not
  inside a plain `<div>`; hoist it to the `{#each}` it belongs to
  (StudioTimeline, D4).
- **A derived declared before `const engine = studio` cannot use
  `engine`.** Order in `<script>` matters for `$derived` initializers;
  read the imported singleton instead.
- **Valibot's `nanoid` action accepts any `[\w-]+` string.** A test with
  `"short"` as a bad id passed; use a value with a space or punctuation.
  A forward reference in a schema (a track holding clips declared later)
  works with `v.optional(v.lazy(() => Schema))`.
- **Popover placement from a button at the far left lands at x = 0.**
  `ContextMenu` with `position="bottom left"` extends leftward from the
  button and clamps to the viewport; the timeline's inserts menu and the
  console's do this alike (pre-existing, noted in D2).

- **Links preload on hover.** The nav's Sign out link pointed at a page
  whose `load` ended the session, so hovering it signed you out. Anything
  with a side effect is a POST (a remote form), never a page load
  (0.2.0).
- **Reloading page data before navigating can swap the target out.** The
  two-factor verify page refreshed its data, the refresh redirected (the
  user was now signed in) and the navigation target read as
  `/undefined`; capture the target first, then navigate with a single
  reload (0.16.0).
- **SvelteKit hides an unexpected error's message in production.** A
  failed AI call surfaced as "Internal Error"; throw `error(502, message)`
  so the reason reaches the client, and show it through `errorMessage`
  (0.10.0).
- **SvelteKit 3 refuses `redirect()` to an external URL.** The file
  permanent link `/f/<code>` answered 500; a plain 302 `Response` to the
  store does it. Behind a proxy a redirect built from the request's
  origin came out `http://`, so redirects on a stage are relative
  (0.123.0).
- **SvelteKit 3 renamed what a script posts to a remote form.** Fields
  are namespaced `field/<form id>`, which broke the blob smoke script;
  `$lib` became `#lib` with extensions, `invalidateAll` became
  `refreshAll`, `$app/environment` became `$app/env`, and `handleError`
  now receives validation errors too, sorted by `kind` (f0d994b,
  0.113.1).

## Testing

- **Headless Chromium names a download "download" when the `download`
  attribute holds a non-ASCII character.** `a.download = "Song · Oct 21
  · 02-32 PM.zip"` (Dawn's default song title, with middle dots) came
  through Playwright 1.63's `download.suggestedFilename()` as
  "download"; "Éclair.zip" and an en dash did the same, while the ASCII
  spelling kept its name. Real Chrome keeps the Unicode name. A spec that
  reads a download's name gives the song an ASCII title first
  (studio-export.spec.ts) (2026-10-21).
- **Validating a writer's XML against its schema finds what a lenient
  reader hides.** Dawn's DAWproject writer had written `Volume` before
  `Pan` and `Mute` inside `Channel` since the start; Bitwig's own JAXB
  reader and Dawn's reader took it, and the first `xmllint --schema
  Project.xsd` refused it (the schema's sequence is Mute, Pan, Sends,
  Volume). `libxml2-wasm` (1.3 MB, MIT, `XsdValidator.fromDoc`) runs the
  same check inside Vitest, so every writer test now validates against
  the schemas kept in `tests/dawproject/` (2026-10-21).
- **`import.meta.url` resolves to `/` under the jsdom environment.** A
  test file that needs a fixture from disk resolves it from
  `process.cwd()` instead of `new URL(..., import.meta.url)`, which
  landed on `/tests/...` (2026-10-21).
- **A `// @vitest-environment jsdom` docblock works inside a Vitest
  project that runs on Node.** The unit project (`src/**/*.test.ts`,
  environment node) still honours the per-file docblock, so a parser that
  needs `DOMParser` (utils/dawprojectRead.ts) is tested beside its module
  without moving it into the jsdom project's `*.svelte.test.ts` pattern
  (2026-10-21).

- **A textarea's text joins its label's accessible name.** `getByLabel("Comment",
  { exact: true })` found the empty box in the create form and nothing in the
  edit form, where the same label wraps a textarea with text: the name was
  "Comment Drags after the bridge". Match a filled control by the start of
  its name (`getByRole("textbox", { name: /^Comment/ })`) or put the label
  text in `aria-label` (sessions review spec).
- **A `{@const}` inside an `{#if}` block is read again as the block closes.**
  A menu's handler set `menuAt = null` and then used `r`, declared as
  `{@const r = menuAt.recording}` in the `{#if menuAt}` block: the const
  re-evaluated on null and the page crashed out of its template. Read what
  a handler needs into a local before clearing the state that shows the
  block (sessions page menu).
- **The fakes' `background()` never runs its callback.** A remote test
  asserting that a notification helper was called sees nothing: the
  notice runs inside `background(() => notify…)`, and the fake
  `background` is a bare `vi.fn()`. Assert on `background` being called,
  or call the captured function (sessions review remote tests).
- **`form()` refuses a valibot schema wrapped in `v.pipe(…, v.check())`.**
  The check's input type is the object alone, which the remote `form`
  overloads do not accept. Keep the form schema a plain `v.object` and do
  the cross-field check in the function with `error(400)` (`ChatSchema`'s
  one-of-two scope).
- **Playwright `count()` counts hidden elements; `getByRole` does not.**
  A closed popover's buttons (display: none) make `count()` non-zero and
  then a `click()` waits forever for visibility. Filter with
  `.filter({ visible: true })` before counting (`deleteStudioSongs`,
  D7). The same helper raced its own deletes behind a fixed wait; wait
  for the row count to drop instead.
- **`getByRole` names match by prefix unless `exact: true`.** "EQ Low"
  also matched "EQ Low freq" and failed strict mode (D2 mixer spec).
- **A status text can match before the thing happened.** "saved" showed
  as soon as a song opened, so a test waiting for it passed before the
  autosave landed and the next step raced it. Wait for "unsaved" and
  then "saved" (D7 spec).
- **Screenshot scripts and the browser suite share the bot's account.**
  A one-off script deleting the bot's songs while the suite runs makes
  a spec fail mid-test. Run them one after the other.
- **A regex in a heredoc gets double-escaped.** `\\d` in a bash heredoc
  writing a `.ts` file becomes a literal backslash in the regex. Check
  the written file (D5 spec).
- **`page.dragAndDrop` drives HTML5 drag-and-drop** with the page's own
  `dataTransfer`, so a library-to-timeline drop is testable without
  synthesized events (D6 spec). In jsdom, dispatch a `dragover` and a
  `drop` with a `dataTransfer` defined on the event instead.
- **Two pages in one Playwright context share the sign-in.** The
  conflict test opens the same song in a second page from
  `context.newPage()` (D7 spec).
- **jsdom lacks `scrollIntoView` and `:popover-open`.** Stub the first
  on `Element.prototype`; scope a popover's content by its `[popover]`
  ancestor rather than the pseudo-class (component tests, D2).
- **Vitest fake timers and promise chains.** Work queued behind
  `.then` does not run until microtasks flush; `await
  vi.advanceTimersByTimeAsync(0)` flushes them (persistence test, D8).
  A mock that captures a resolver inside its implementation has not
  captured it until the mock ran.
- **Oxlint's `unbound-method` flags `expect(obj.method)`.** Hoist the
  spies (`vi.hoisted`) and hand them to the mocks, then assert on the
  spies (`instruments.test.ts`, D6). It also wants `sort` to have a
  comparator and `expect(...).toBeDisabled()` awaited in Playwright.
- **`git add -A -- <path>` fails on a path already removed with
  `git rm`.** Leave removed files out of the list; the removal is
  staged already.

- **Chromium fakes a microphone.** `--use-fake-device-for-media-stream
  --use-fake-ui-for-media-stream --use-file-for-fake-audio-capture=<wav>`
  plays a WAV as the input, which is how the recorder, looper and Studio
  specs record; iOS Safari needs a real phone (docs/demo-recording.md
  "Testing", `playwright.config.ts`).
- **The CSP forbids string evaluation in `page.evaluate`.** The browser
  specs pass the window as a handle and reach the engines through the dev
  build's `window.__studio`, `__looper` and friends instead of evaluating
  strings (fc86144, docs/testing.md "Browser tests").
- **The varlock Vite integration bakes real ids into a module under
  test.** The Blob test "passed" only because its hard-coded store ids
  happened to be production's; derive expectations from the `ENV` the
  test actually sees, and have the env mocks export `initVarlockEnv`
  (2ac4fb4, ce180b0).
- **`@vitest/coverage-v8` must be pinned to the Vitest that Vite+
  bundles**, and instrumentation slows the FFT-heavy analysis tests
  enough to need a longer timeout; lines in `.svelte` files count only
  for the component project, so engines behind Web Audio read low
  (90a4534, docs/testing.md "Coverage").
- **A secrets-scan action must be on the repository's allowed-actions
  list** (`gitleaks/gitleaks-action@*`) or the workflow never starts, with
  no error in the run list (1003030).

## Database and tooling

- **A schema floor hides a missing value.** A stem with no stored length
  became a Dawn clip of 0.001 s, the clip schema's minimum, which passed
  validation and drew nothing: the import had turned "unknown" into
  "tiny". Treat nullable metadata as unknown all the way down (measure it,
  or fill it in when the real value appears) rather than clamping it into
  a valid-looking number (stems into Dawn, 2026-10-20).
- **Turso answers 502 to drizzle-kit's migration batch now and then
  while single statements go through.** `bun run db:migrate:steps`
  applies the statements one at a time with the same journal rows
  (0089/0090, and the fallback for 0091).
- **drizzle-kit `generate` through varlock** needs the environment
  (`bun run db:generate`), and a `v.lazy` schema in valibot has no
  bearing on the Drizzle side.
- **Fallow flags a type re-export and unused stage factories.** Keep
  internal factories unexported; re-export a type only where something
  imports it (D2, D6).
- **cspell wants every technical term listed.** `words:` in
  `cspell.config.yaml` (libebur, sinc, WSOLA); `bun run spell:us`
  catches British spellings in copy, comments included.
- **Phosphor icon names can be checked before use** against
  `node_modules/@iconify-json/ph/icons.json`; an unknown name renders
  nothing without an error. UnoCSS likewise renders nothing for a color
  that is not in the palette (`bg-sage` is not; `bg-green-300` is).

- **Bundling does not rescue a CommonJS server dependency on Vercel.**
  `ssr.noExternal` leaves the inner `require()` in place (sanitize-html
  still required htmlparser2 10, ESM-only, and the nested copy was not in
  the function), and pinning to the last CommonJS htmlparser2 did not
  load either; the sanitizer was rewritten on parse5. After a build,
  `.vercel/output/functions/*/node_modules` shows what was packed
  (1167412, efd728f, e47a516, 8dc44cc; docs/environment.md "Server
  dependencies must be ESM").
- **Vercel's file tracer sees only literal imports.** tfjs and Basic
  Pitch were never packed because `notes.ts` imported them by a variable
  name, so notes transcription silently failed on every song page until a
  literal `import()` named them (`traceTranscriptionDeps`); the tracer
  resolves `better-auth` to its package.json alone and never copies
  `dist/` ("Cannot find module 'better-auth'"), hence `ssr.noExternal` for
  that one, which is pure ESM; it special-cases `ffmpeg-static`, whose
  postinstall download also needs `trustedDependencies` under Bun
  (`server/notes.ts`, `vite.config.ts`, 0.17.0,
  docs/uploads-and-blob.md).
- **A function's fetch of its own site is challenged by the firewall.**
  tfjs's node-fetch client got a 429 on the model file; Node's own
  `fetch` under a named user agent passed for a while, and the model now
  travels bundled as JSON written to the job's temp dir (17b26ad,
  8577cf6). The dev VM's address bypasses the bot challenge, which is why
  `smoke:urls` can run there (docs/testing.md).
- **The dev server cannot call itself through the exe.dev proxy.** The
  jobs self-call used the proxy's origin and was refused, so Chrome takes
  on dev stayed raw PCM with no MP3 and nobody noticed; in dev it targets
  localhost (495ba61).
- **`vercel.json` host redirects stopped applying once the dashboard's
  domain redirect was removed** (every host served the site), so vanity
  domains redirect from the server hook with a 308 (58fed89,
  `utils/vanityHostTarget.ts`). An edge rule `/:account/ideas` also
  caught `/docs/ideas`, so account-scoped redirects stay in SvelteKit
  (cfb4fc0). The `X-Robots-Tag` rule for static files in `vercel.json`
  must be widened for each new public page; `/tuner` carried `noindex` in
  production from the day it shipped (0.28.0).
- **Vercel's bundled Bun cannot read the v2 lock file Bun 1.4 writes**,
  so it ignored `bun.lock` and resolved fresh on every build; `vercel.json`
  installs with `npx bun@<pinned> install --frozen-lockfile`. Dependabot's
  bun updater rejects the same lock file, so it watches Actions only
  (40eb569, 8b72009).
- **Vite evaluates its config before a plugin can inject env.** The
  Sentry plugin saw no token until `@varlock/vite-integration` was
  imported first (it runs `varlock load` and fills `process.env` at
  import); `varlock run -- vp build` is not an option on Vercel, where
  there is no `OP_TOKEN` and the CLI cannot read the encrypted integration
  variables (e72e8f9, 33c527b, 86b464e). Under `SKIP_VARLOCK` the plugin
  module must not even be imported, since it reads `.env.schema` on import
  and complains (f2e2fc2).
- **UnoCSS `presetWebFonts` fetches the provider's CSS when the config
  loads.** That timed out in CI's test job; splicing the preset out under
  tests broke CSS hot reload in dev, so it stays with the no-fetch
  provider under Vitest and CI while builds still inline the fonts
  (a9e255a, 0.35.0).
- **`@libsql/client` 0.18 rejects the `turso://` URLs Turso's newer
  dashboard hands out**, though the database speaks the same protocol;
  `utils/libsqlUrl.ts` swaps the scheme wherever a client opens, so either
  form may sit in 1Password (2ac4fb4).

## Packages

- **Reaper runs headless under Xvfb and takes a ReaScript on its command
  line.** `Xvfb :99` then `reaper -cfgfile <ini> -nosplash -new
  script.lua` runs the script at startup with no display, sound card or
  license step (the evaluation build asks nothing); the script saves
  with `Main_SaveProjectEx` and quits with action 40004. Dialogs it
  raises anyway (no audio device, the MIDI import options, "create
  directory?") are answered by `xdotool windowfocus` + `key Return`;
  `windowactivate` fails because the bare display has no window
  manager. `InsertMedia(file, 1 | 4096)` places a Broadcast WAV at its
  `bext` time reference (Dawn's clips landed to the sample), and
  `GetMediaFileMetadata(source, "BWF:TimeReference")` reads the raw
  value. The MIDI import dialog's choices live in reaper.ini as
  `midiimport`, a bit set: 1 expands the file's tracks to Reaper
  tracks, 2 imports the tempo map, 4 imports the markers; a marker
  imported without the tempo map lands at its tick position read at the
  project's tempo (12.5 s became 11.75 s). `-cfgfile` keeps all of that
  in a folder of the run's own (scripts/interop/reaper.mjs,
  2026-10-21).
- **Audacity's scripting pipe (mod-script-pipe) under a virtual display**
  (scripts/interop/audacity.mjs, 2026-10-21): Ubuntu's `audacity`
  package carries the module, the AppImage 3.7.9 crashed on this VM
  (exit 255, no window) and 4.0.1 has no module. A module Audacity has
  not seen before gets status 4 ("new") in `[Module]` and is not loaded,
  whatever status the config asked for: name it in `[ModulePath]` and
  `[ModuleDateTime]` too and status 1 holds. wxWidgets puts the config
  under `XDG_CONFIG_HOME`, so a run can have its own; `[Directories]
  TempDir` keeps the autosave out of `/var/tmp`, where a killed run's
  project brings a crash-recovery dialog next time that blocks the pipe.
  A pipe response stops at 32 KB (`GetInfo: Type=Commands Format=JSON`
  never finishes; `Format=Brief` does). `Import2` of a text file shows a
  modal error that blocks the pipe until dismissed; labels come in
  through the `ImportLabels:` menu command, whose GTK dialog takes a
  path after ctrl+L. A command's answer ends with a line starting
  `BatchCommand finished`; blank lines come before it. Open the `to`
  pipe with `O_NONBLOCK` to learn whether Audacity is reading (ENXIO
  when not). `xdotool windowfocus` works without a window manager where
  `windowactivate` fails; a `pkill -f`/`pgrep -f` pattern that appears
  in the running shell's own command line kills that shell.
- **Sandyne (the free DAW) renders and inspects projects from the
  command line with no display**, on a VM with no sound card:
  `sandyne inspect file.sand` and `sandyne rendertracks file.sand
  --output-dir out --format wav` (JACK and ALSA complaints on stderr,
  harmless). Its project file is plain JSON, its Linux build a tarball
  installed by `install.sh --accept-license` into
  `~/Applications/Sandyne`. The GUI starts under Xvfb with `--no-gpu`.
  Its `--ws-control` socket speaks TLS with a self-signed certificate it
  writes to `~/.config/Sandyne/control-cert.pem`, so a plain `ws://`
  client is dropped at the handshake (2026-10-21). A `.sand` written by
  hand needs only `version`, `global` (bpm, beatsPerBar), `tracks`
  (trackId, index, type 1 sample or 0 synth with `internalInstrumentId`,
  name, volume, pan, mute, solo, contentIds) and `contents` (type 1
  sample with `sampleFilePath` relative to the project file, or type 0
  notes with `notesData` in beats from the clip; `startBeat`,
  `lengthBeats`, `contentStartOffset` in beats); `rendertracks` names
  the files `<title>_NN_<track>.wav`, 24-bit at 44.1 kHz, and starts a
  note's voice at the head of its render block, a few ms early.
- **Ardour's headless `ardour8-lua` cannot import.** Import goes through
  `Editor:do_import`, which only the GUI has; `Session.import_files`,
  `RegionFactory` and `ImportStatus` are not bound in the headless
  interpreter, and no Dummy backend is listed on Ubuntu's 8.4 package
  (`AudioEngine:start` answers −1). An Ardour check needs the GUI under
  Xvfb, driven by its own action scripts, or its session XML written by
  hand (2026-10-21).
- **Bitwig's DAWproject reference library writes a test corpus.** The
  repository ships no example projects, but `./gradlew test` (OpenJDK 21)
  writes twenty into `target/`, covering beats and seconds, offsets,
  fades, warps, controller automation, alias clips, markers and a plugin:
  the best stand-in for a real export when no DAW is at hand (2026-10-21).
- **DawVert converts DAW projects to and from DAWproject from the command
  line** (`python3 dawvert_cmd.py -i in -ot dawproject -o out`, Python
  3.12, its requirements in a `uv` venv). It reads Reaper, Ableton Live 11,
  FL Studio, LMMS and MIDI, among others, and reads DAWproject back into
  those, so it is a second opinion on a DAWproject writer (2026-10-21).

- **`@vercel/blob`'s `put` retries, and a stream cannot be read twice.** A
  Blob-to-Blob copy that handed `fetch`'s body stream to `put` worked until
  a part failed and the SDK retried: "Response body object should not be
  disturbed or locked", and a five-stem import stopped at the third. Use
  the SDK's `copy` within a store (the service copies, nothing passes
  through the function) and a buffered `Buffer` across stores (`copyBlob`,
  2026-10-20).
- **`@mediabunny/mp3-encoder` 1.62.0** (MPL-2.0, ESM, peer `mediabunny
  ^1.0.0`): `registerMp3Encoder()` adds LAME as a mediabunny custom
  encoder, and a custom encoder wins over a native one, so register it
  only on the first encode (`encodeMp3.ts` imports it dynamically; it is
  312 kB with the worker and WASM inlined, spawned from a blob URL, so a
  CSP would need `worker-src blob:`). Three things the types do not say:
  an explicit `Quality({ bitrate })` reaches LAME unsnapped (mediabunny
  snaps only the bitrates it derives from a quality level), so snap to
  the Layer III set yourself; the encoder's `supports` takes only the
  MPEG rates (48, 44.1, 32 kHz and their halves and quarters), so a 96 kHz
  buffer needs `transform.sampleRate`; and a planar `AudioSample` is one
  `Float32Array` with the channels laid end to end, five seconds at a time
  the way `AudioSample.fromAudioBuffer` does it (Dawn MP3 export,
  2026-10-20).
- **signalsmith-stretch 1.3.2** (MIT, ESM): worklet from a blob URL
  plus WASM; fine where the CSP allows it, set aside here (see Browser
  platform).
- **fflate** zips in the browser synchronously (`zipSync`) and streams
  on the server (`Zip`, `ZipPassThrough`); audio goes in stored (level
  0), text deflated. A `.dawproject` is a zip with `project.xml`,
  `metadata.xml` and the audio.
- **Valibot** `v.picklist` over a `const` array keeps one source of
  truth for an enum and its type (`STUDIO_FADE_SHAPES`,
  `STUDIO_INSTRUMENTS`).

- **Better Auth turns a 403 from `user.create.before` into a fake
  success.** The sign-up route uses that as its duplicate-email cover, so
  a gate that refuses must throw a 400 with a reason (57b7536,
  docs/auth.md "Invite-only sign-up").
- **Better Auth's handler ignores a request whose origin differs from
  `baseURL`.** With the URL pinned to production for every non-dev build,
  every `/api/auth/*` call on a preview answered the app's 404 page and
  nobody could sign in on staging; previews infer it from the request
  (7b9ad2a).
- **Better Auth encrypts TOTP secrets with `BETTER_AUTH_SECRET`.** A
  `two_factor` row copied to a stage with its own secret can never verify
  and the retries trip the plugin's 3-per-10-seconds limit; a restore
  leaves the table out and users re-enrol per stage (5bfa611).
- **`@vercel/blob` prefers OIDC whenever `VERCEL_OIDC_TOKEN` is set**
  (it is, in `.env.local` after `vercel env pull`) and that fails in
  development, so every call passes `token` explicitly;
  `onUploadCompleted` cannot reach localhost, so the browser's own ready
  report is the primary path and the webhook a production backstop
  (docs/environment.md, docs/uploads-and-blob.md).
- **`@vercel/analytics` and `@vercel/speed-insights` `/sveltekit` entries
  still import `$app/stores`**, removed in SvelteKit 3; inject from their
  generic entries and report the route after each navigation yourself
  (`src/lib/observability.ts`, 0.113.1).
- **`@sentry/sveltekit`'s server entry re-exports the Vite plugin**,
  dragging Vite, esbuild and Babel into every cold start, and its ESM
  loader hook slows every import after it; `autoInstrument: false`
  because the load wrappers import that entry into every route
  (docs/environment.md "Sentry", b59e9dc).
- **DOMPurify's server build pulls in jsdom**, whose
  `html-encoding-sniffer` now depends on an ESM-only package; it took
  production down on every route at cold start (1167412;
  `server/sanitize.ts` header).
- **The in-app markdown editor (woof-editor) saves headings with
  brackets escaped** (`## \[0.31.0\]`), so a changelog parser that knows
  only `## [x.y.z]` emptied the Releases page after every in-app edit;
  accept both spellings (0.31.1, `parseChangelog`).

## `decodeAudioData` never says what rate a file was (2026-10-21)

`AudioContext.decodeAudioData` and `OfflineAudioContext.decodeAudioData` resample to the context's rate and return a buffer at that rate; nothing in the result says what the file's own rate was. So a stem uploader or an import that wants to compare a file's rate with the song's has to read the header itself: `utils/audioSampleRate.ts` reads WAV and RF64 (`fmt `), AIFF (`COMM`, an 80-bit float), FLAC (STREAMINFO's 20 bits), MP3 (the first frame header after the ID3v2 tag; the version bits halve or quarter the table), MP4 (the `mp4a`/`alac` sample entry's 16.16 rate, so 96 kHz AAC, rarer than rare, reads as 0 and comes back null) and Ogg (the Vorbis identification header; Opus is always 48 kHz). Surfaced building the sample-rate setting (docs/multitrack-recorder.md "Sample rates"). The flip side is useful: `new OfflineAudioContext(1, 1, rate).decodeAudioData(bytes)` is a free, exact resampler to `rate`, and an `OfflineAudioContext` at the song's rate playing buffers decoded at the device's resamples them on the way (`audio/resampleBuffer.ts`, and how the Studio's offline render now comes out at the song's rate on every machine).

## vite-plus: the Vite alias in package.json moves with it (2026-10-22)

`vite-plus` pins its own Vite build through two aliases in package.json: `"vite": "npm:@voidzero-dev/vite-plus-core@<version>"` in devDependencies and again under the overrides. `bun add vite-plus@1.3.0` bumps `vite-plus` and `@voidzero-dev/vite-plus-core` but not those alias strings, and `vp build` then refuses to run ("Expected @voidzero-dev/vite-plus-core@1.3.0, but found 1.1.0 at node_modules/vite/package.json. Run `vp migrate`"). Vitest, lint and svelte-check ran fine on the mismatch, so only the build caught it. Change the two alias lines to the new version (or run `vp migrate`) and `bun install`. Then the dev server, and only the dev server, failed with SvelteKit's `vite_ssr_environment_not_runnable` ("must be a `RunnableDevEnvironment`"): `bun install` had left a second copy of the core at `node_modules/vite-plus/node_modules/vite`, so the `vp` CLI ran one Vite and SvelteKit imported another, and the `instanceof` check behind that error fails across two instances (SvelteKit's runner.js says as much). The build, Vitest, lint and svelte-check were all fine with it. `rm -rf node_modules && bun install` left one copy and the dev server came back; check `ls node_modules/vite-plus/node_modules` after any vite-plus bump. Surfaced updating the packages after Dependabot's Vitest advisory.

## TypeScript 7 is not for this stack yet (2026-10-22; it is since 2027-01-02, see the top)

`typescript@7.0.2` on npm is the Go compiler: a `tsc` binary per platform (`@typescript/typescript-linux-x64` and sixteen siblings) and not the JavaScript API that tooling loads. With it installed, `bun run check` and `bun run lint` both died before doing anything, in Vite's config hook ("Cannot read properties of undefined (reading 'readFile')": something in SvelteKit's or vite-plugin-svelte's config resolution reaches for `ts.sys`, which is not there). The peer ranges say as much: svelte-check 4.7.7 wants `^5 || ^6`, @sveltejs/kit 3.1 `^6`; only vite-plus's core admits `^7`. Reverted to 6.0.3. Try again when svelte-check and kit declare 7 in their peers (`npm view svelte-check peerDependencies`).

## Reaper's tempo is quarter notes a minute in any time signature; the transport shows the "divided" one (2026-10-23)

From a probe (a project with `TEMPO 120 6 8` and a tempo point carrying `(8 << 16) | 6`, opened in Reaper 7.82 under Xvfb and read through the API), for Dawn's time-signature denominators (utils/rpp.ts, utils/rppRead.ts).

- **`TEMPO` and the `PT` points store the quarter-note tempo.** At 120 in 6/8, `TimeMap2_timeToQN(0, 1.5)` is 3: 120 quarter notes a minute, a 6/8 measure three of them (1.5 s; `TimeMap2_beatsToTime(0, 0, 1)` = 1.5).
- **`TimeMap2_GetDividedBpmAtTime` is 240 there**: the tempo in beats of the bottom number, which is what Reaper's transport displays ("240" for that 6/8). `TimeMap_GetTimeSigAtTime` returns 120, the stored tempo, with 6/8.
- So a DAW-style tempo (Live, Bitwig, a MIDI file and Dawn all count quarter notes) goes into an `.rpp` unscaled whatever the signature, and the `(denominator << 16) | numerator` on a point carries the bottom number.

## Vercel redirects skip header rules; vp check types scripts; package.json edits bounce the dev server (2026-10-25)

From the indexability audit (scripts/seo-audit.ts, docs/security.md "Indexability audit").

- **vercel.json's `redirects` answer before any `headers` rule applies**, so a 308 from an old address carries no `X-Robots-Tag`; harmless when the target is noindex, but the audit lists such routes as exceptions rather than clean.
- **`vp check` type-checks `scripts/*.ts` and infers types from imported `.mjs` modules**: reassigning a field of a value a JS function returned fails until the value is typed as `Record<string, unknown>`.
- **Editing package.json restarts the Vite dev server for a moment**; a script hitting it right then is refused. Wait a second before probing.

## Drizzle `with` objects, and a chat panel that reopens itself (2026-10-25)

From the chat's mentions and reactions (docs/chat.md).

- **A Drizzle relational `with` object shared `as const` must not carry `orderBy`:** the readonly tuple does not fit drizzle's mutable array type, so the shared relation set leaves ordering to the caller (the reactions are folded in set order anyway).
- **The song page reopens the chat panel on its own after a reload** when the address carried `?open=chat` or the panel was open before, so a Playwright step that clicks "Chat" to open it closes it instead; check the dialog's visibility first.

## Remote forms in Playwright, and Fallow's view of a prop passed straight through (2026-10-25)

From the short links page (/settings/links, docs/security.md "Short links").

- **A remote form field's `as("text", …)` input renders with no `type` attribute**, so a Playwright `input[type=text]` locator misses it; locate by placeholder, label or name. The `name` of a `.for(id)` form's field carries a suffix (`slug/<hash>/setShortLinkSlug`), so match it with `name^=`.
- **Fallow reports a Svelte prop unused when its only use is as an attribute on a child component** (`<Child before={prefix} />`); deriving the value inside the child instead keeps the audit quiet.
- **`pcmCache`-style "never throws" facades hide a failed write from a `write` call's result**; see the engine entry above for the `stat` confirmation.

## A message-fed AudioWorklet voice: transfers, duplicate needs, offline timing (2026-10-25)

From building the Studio's streaming voice (static/worklets/stream-voice.js, audio/streamVoice.ts; docs/multitrack-recorder.md "Scale and structure"), proved in headless Chromium live (a voice scheduled 0.5 s ahead began on time, ended at 2.56 s against 2.552 expected, nothing starved) and offline (first non-zero sample exactly at a mid-block start frame).

- **Planes that are views of one `ArrayBuffer`** (as a cache range read returns them) must list that buffer **once** in `postMessage`'s transfer list; listing it per plane throws `DataCloneError`.
- **A voice's first blocks can run before its pre-read has all landed**, since feed messages arrive between render quanta, so the processor posts a `need` it does not need; the facade keeps one read pump and takes `want = max(want, upto)`, which makes the duplicates harmless.
- **An `OfflineAudioContext` renders far ahead of messages**, so testing a message-fed worklet offline needs `ctx.suspend(t)` checkpoints to let the feeds land before the frames they cover.
- **The cache worker's writes block range reads unless sliced:** a 160 MB write took 844 ms whole; in 8 MB slices with a `MessageChannel` yield between (a chained `setTimeout` gets throttled), reads of another file completed during it at a median of 22 ms, worst 154 ms (the final flush and move), well inside the voice's 1.5 s lead.
- **`pcmCache.write` resolves the same whether the copy was written or not** (a miss is never an error), so the engine confirms a copy with a `stat` afterwards before marking a source `onDisk`; and a buffer read back from disk says nothing about its origin, so a source held as a blob (the browser-kept song) is excluded explicitly or it would be marked on disk with no copy.
- **The singleton engine opens its context once per module**, so a test of the "worklet refused" fallback re-imports it with `vi.resetModules()`.
- **A 16-tap Kaiser-windowed sinc (β 7, cutoff 0.9 of the lower Nyquist, 512 tabulated phases)** resamples 48 to 44.1 kHz at -72 dB error at 1 kHz and -65 dB at 10 kHz, about 3 ms per second of stereo; 44.1 to 48 at 15 kHz is only -39 dB, the short kernel's roll-off.

## `bunx oxfmt <file>` ignores the project's formatting config (2026-10-28)

From the v0.194.0 release: `bunx oxfmt CHANGELOG.md package.json` printed
"No config found, using defaults" and rewrote package.json with two-space
indentation, after the release's `bun run lint` had already passed; the
commit carried it and the next `vp check` failed on formatting. The
project's formatter settings live with Vite+ (`vp fmt`, what `bun run
format` runs), not in an `.oxfmtrc`, so the standalone binary falls back
to its defaults. Format single files with `bunx vp fmt <file>` or run
`bun run format`; never `bunx oxfmt` directly.

## Fallow's audit JSON keeps the new-only verdict under `attribution` (2026-10-28)

From the v0.192.0 release gates (fallow 3.36.0, `bunx fallow audit --format json`):

- **There is no top-level `findings` array.** The document is `{ verdict, summary, attribution, gate_outcomes, dead_code, duplication, complexity, … }`: the per-finding `introduced: true` and `attribution: "introduced" | "worsened" | "inherited"` flags sit on `complexity.findings[]` (with `worsened_metrics`), and the verdict's own tally is `attribution` at the top (`gate: "new-only"`, `worsened`, the counts `dead_code_introduced`, `complexity_introduced`, `complexity_worsened`, `duplication_introduced`, `styling_introduced`). A filter written for a flat `findings[].introduced` reads nothing and reports "0 introduced", which is what the release gate did for several releases: a duplicate export (`accountOfRecordingSession` in both `access.ts` and `data.ts`, from v0.190.0) went unseen until the text output was read. The gate check is now `jq '.attribution'` plus `jq '.complexity.findings[] | select(.introduced or .attribution == "worsened") | {path, name, cyclomatic}'`, with the text output (`bunx fallow audit`) read when the verdict is not pass.

## A module-level Drizzle column reference in data.ts breaks a test that mocks the schema (2026-10-28)

From `src/routes/api/warm/long/server.test.ts` failing after `sessionRecordingOrder` was added to `src/lib/server/data.ts`:

- **`const order = [asc(sessionRecording.sortOrder), …]` at module level runs when data.ts is imported**, and a test that mocks `#lib/server/db/index.js` with a partial `schema` (the warm-function test does, to see which route config a page declares) has no `sessionRecording` there, so the import itself throws `Cannot read properties of undefined (reading 'sortOrder')` from a test about something else. Column references belong inside functions (`const order = () => [...]`), evaluated when a query runs; a shared order is a function, not a constant.

## OPFS from a Studio page: fast in Chromium, closed in Playwright's Linux WebKit (2026-10-24)

From a spike for the Studio's disk cache of decoded sources (docs/multitrack-recorder.md "Scale and structure"; docs/dawn-daw-plan.md D8), a Playwright page on the dev server's origin writing and reading a four-minute stereo file (46 MB at 16-bit) in the Origin Private File System.

- **Chromium (headless, this VM):** a worker's `FileSystemSyncAccessHandle` wrote at 320 MB/s and read 256 KB ranges at 300 MB/s, the whole file at 785 MB/s; the main thread's `getFile().slice().arrayBuffer()` read it at 1284 MB/s and `createWritable` wrote at 277 MB/s; rebuilding a 4-minute stereo `AudioBuffer` from 16-bit PCM took 66 ms; `navigator.storage.estimate()` offered 10.7 GB. Disk reads are not the bottleneck of a cache or of a streamed voice; the budget is.
- **Playwright's WebKit on Linux cannot open OPFS:** `navigator.storage.getDirectory()` throws `UnknownError: The operation failed for an unknown transient reason`, though `estimate()` answers (1.0 GB). Safari proper has OPFS and sync access handles in dedicated workers but no `createWritable`, so a cache must write from a worker and must treat every OPFS error as a miss. Safari's real throughput and quota are measured on a device, not here.
- **Safari on a MacBook Pro (Kevin, 2026-10-24):** the cache worked (the menu item present, no warning, a reopened song fetched no `.flac`/`.wav`), and `navigator.storage.estimate()` answered a quota of 82.5 GB with five recordings (277 MB) kept, so the cache runs on its own 2 GB ceiling there. **On Kevin's iPhone the cache works in a regular tab and is refused in Private Browsing:** in a private tab the first OPFS call, `navigator.storage.getDirectory()` itself on the main thread as much as in the worker, fails with the same `UnknownError: The operation failed for an unknown transient reason` as Playwright's WebKit, the facade warns once and the song plays from the network as designed, `estimate()` answering zeros. In a regular tab the menu item appears with the five recordings (264 MB) kept and no warning, and `estimate()` answers a quota of 41.2 GB, half the Mac's; both are far past the cache's 2 GB ceiling, so storage is not the constraint on either device. The lesson: that wording is WebKit's ephemeral session refusing storage, not a device limit; a cache must treat it as a miss (it does), and a streamed voice over the disk copies still needs a Blob-range path for private tabs. Safari's tracking prevention also deletes a site's script-written storage, OPFS included, after seven days of Safari use without a visit (Home Screen web apps exempt), harmless for a cache.
- **Playwright's Linux WebKit cannot play audio either:** its `AudioContext` reports `running` but `currentTime` advanced 0.075 s in 2.5 s of the Dawn demo playing (no output device), so a playback spec cannot run there; an `OfflineAudioContext` renders fine (used to prove that `copyToChannel` from a Float32 view with a 20-byte offset, as the cache's files are read, and a `start(at, offset, duration)` into a context at another rate both render in WebKit). Chromium plays a song from the cache after a reload: position advancing, a two-second offline render with signal, no Blob fetch.

## Reaper's take volume envelope runs in take time, from a rendered probe (2026-10-24)

From `bun run interop:rpp` (scripts/interop/rpp.ts and rpp.lua): Reaper 7.82 opening an item at play rate 0.8 whose take carries a `<VOLENV` (after the take's `<SOURCE`, before the next `TAKE`), read through `GetTakeEnvelopeByName(take, "Volume")` and rendered with the envelope on and switched off (`ACT 0` through `SetEnvelopeStateChunk`), the ratio of the two renders being the envelope as Reaper plays it; for Dawn's clip gain envelopes (utils/rpp.ts, utils/rppRead.ts).

- **A point's position is take time from the item's start, not item seconds**: it plays at position ÷ play rate. A step written at 1.2 played at 1.505 s into the item (1.5 = 1.2 ÷ 0.8 wanted), so a content second `t` of a clip at offset `o` goes out as `(t − o) × rate`, as a stretch marker's position does. The start offset does not shift it: 0 is the item's start whatever `SOFFS` is.
- **The value is plain amplitude** (1 is 0 dB): a point of 0.25 rendered at 0.250 of the unenveloped level. `GetEnvelopePoint` returns the positions and values as written, shape 0 linear.
- **The master's envelope silences a solo render too**: to render past the master's own volume envelope, switch it off through its chunk and restore the chunk after.

## Reaper's play rate, start offset and stretch markers, from a probe (2026-10-23)

From `bun run interop:rpp` opening Dawn's project in Reaper 7.82 and reading the items back through the API (`GetMediaItemTakeInfo_Value`, `GetTakeStretchMarker`), for Dawn's clip warps (utils/rpp.ts, utils/rppRead.ts).

- **`PLAYRATE <rate> <preserve pitch> …` on a take is the rate the source plays at**: 0.8 plays a file over 1.25 times its length; the second field 1 keeps the pitch (`B_PPITCH`). The item's `LENGTH` stays in project seconds.
- **`SOFFS` (`D_STARTOFFS`) is in the source's own seconds, whatever the play rate**: a clip starting 1.25 s into content at rate 0.8 starts 1.0 s into the file.
- **`SM <position> <source position>` lines on a take are stretch markers**, read back as written by `GetTakeStretchMarker`: the position in take time (seconds from the item's start at play rate 1; the API documents take time as the item position times the play rate), the source position in the file's seconds. Dawn writes an uneven warp as markers over a plain item at rate 1, and reads markers with their positions divided by the rate.

## Reaper's tempo ramps are linear in seconds, and a time signature on a point starts a measure (2026-10-23)

From a probe project opened in Reaper 7.82 under Xvfb and asked through its API (`TimeMap2_GetDividedBpmAtTime`, `TimeMap2_timeToQN`, `GetTempoTimeSigMarker`), for Dawn's tempo ramps (utils/rpp.ts, utils/rppRead.ts, audio/measures.ts).

- **A `TEMPOENVEX` point with shape 0 ramps the tempo linearly with the seconds to the next point**: 120 at 0 s ramping to 60 at 8 s gave 90 bpm at 4 s and twelve quarter notes at 8 s (the mean tempo times the span), where a ramp linear over the beats (a DAWproject's or Live's lane) would give 84.85 and 11.54. Dawn keeps a Reaper ramp on a "time" curve and a DAWproject's or Live's on a "beats" curve, and a writer lays a ramp of the other curve down bar by bar.
- **A point carrying a time signature starts a new measure, and Reaper pads the partial bar before it**: with 3/4 from 8 s and a point at 20 s (16 beats later, a third of a bar into bar 10) stamped 3/4, Reaper counted 34 quarter notes at 20 s instead of 32 and put the marker at measure 10; the same point with no time signature (`PT 20 60 1 0 0 0`, the marker reading -1/-1) counted 32. Dawn's writer now stamps the signature only on the first point and where the meter changes, as Reaper's own `(denominator << 16) | numerator` with the "0 1" flag after it.
- **`TimeMap2_timeToBeats` returns beats within the measure, the measure, its length, then the full beat count, then the denominator**; `TimeMap2_timeToQN` is the plain quarter-note count and the one to compare across meters.

## Reaper's mute, send and master envelopes, from a rendered probe (2026-10-22)

From a probe project rendered by Reaper 7.82 under Xvfb (a sine item with a `<MUTEENV`, a receive with an `<AUXVOLENV`, a `<MASTERVOLENV`), for the wider automation (utils/rpp.ts, utils/rppRead.ts).

- **A mute envelope's 0 is muted, 1 is on.** The render was silent where the envelope sat at 0 and sounded where it sat at 1, so Dawn's mute lane (1 muted) goes out inverted, with shape 1 (square) on every point and `DEFSHAPE 1`, and comes back the same way.
- **A send's envelopes live on the receiving track, right after the `AUXRECV` line they belong to**: Reaper read an `<AUXVOLENV` placed there (the send was silent until its point), and when asked through the API (`GetTrackSendInfo_Value(track, -1, i, "P_ENV:<PANENV")`) it saved the new `<AUXPANENV` in the same place. The reader walks a track's body in order and gives each `AUXRECV` the `AUXVOLENV` block that follows it.
- **The master's envelopes are project-level blocks after `MASTER_VOLUME`** (`<MASTERVOLENV`, kin to `<MASTERPLAYSPEEDENV` in the corpus): the render came out at a quarter where its point said 0.25, and the interop's mix render went silent where the envelope reached 0. `GetTrackEnvelopeByName(master, "Volume")` found nothing, so the interop probe reads the master's envelopes by chunk name (`GetTrackEnvelope` + `GetEnvelopeStateChunk`). **The master has no mute envelope**: a `<MASTERMUTEENV` block written by hand was dropped when Reaper saved the project (its master carries volume, pan, width and play rate envelopes only), so Dawn's master mute lane is not written to a Reaper project.
- **Reaper renders from a script with `GetSetProjectInfo(0, "RENDER_*")` and `Main_OnCommand(42230, 0)`**: `RENDER_BOUNDSFLAG` 1 (the whole project), `RENDER_FILE` a folder, `RENDER_PATTERN` the name, `RENDER_FORMAT` a base64 config (`ZXZhdyAQAAAA`: WAV, 32-bit float); the render answered its "Error opening devices" and query dialogs through xdotool as the interop runner does.

## Bitwig's DAWproject expression lanes sit where the schema allows one child (2026-10-22)

From writing the clip expression lanes (utils/dawproject.ts, docs/dawproject-plan.md item 3).

- **Bitwig writes a notes clip's controller lanes as `<Points>` beside the `<Notes>` inside the `<Clip>`**, each with a `<Target expression="channelController" channel="0" controller="7"/>` and `RealPoint`s in the clip's content time. The schema's `clip` type holds a single `xs:choice` child (`minOccurs="0"`, no `maxOccurs`), so Bitwig's own export does not validate against Bitwig's own `Project.xsd`; a `<Lanes>` wrapper would, but nothing in the wild writes that. Dawn writes the lanes the way Bitwig does and skips the schema check in that one test (`dawproject.test.ts`), keeping it on the rest of the writer.
- **An audio clip's gain line goes the same way** (2026-10-24, utils/dawproject.ts): `<Points unit="linear">` on `<Target expression="gain"/>` beside the `<Audio>`/`<Warps>`, in the clip's content seconds; `xmllint` rejects it ("Element 'Points': This element is not expected") and accepts the same points wrapped in `<Lanes>`, which the reader also takes. The schema and the round trip are the only proof: no DAW here imports DAWproject.
- **The plan had it wrong that the piano took pitch bend and modulation from a clip.** `PianoEngine.#onMidi` moved the wah with CC 1/11/4 and the pedal with CC 64, but nothing bent a voice: `SynthVoice` and `SampledVoice` had no way to change pitch after the start. The bend went in as `bend?(semitones, at)` on both (detune on the oscillators, `playbackRate` on the sample sources, `setTargetAtTime` for a 5 ms glide), and a voice started while a bend is in force starts bent.
- **Reaper's `E` lines carry any channel message**, so controllers (`b0 cc vv`), the bend (`e0 lsb msb`) and channel pressure (`d0 vv`) go in beside the notes with no other change; the sort order within a tick is Dawn's own (offs, then controls, then ons, then the all-notes-off), so a pedal change at a note's start precedes the note.

## Ableton Live's set format, from public sets and DawVert (2026-10-22)

From reading nine public `.als` files (Live 9.7 to 12.2.1) and DawVert's `plugins/input/r_ableton.py` and `objects/file_proj/_ableton/*` for `utils/alsRead.ts`; nothing checked in Live itself (there is no Linux Live):

- **A set is gzipped XML** (`1f 8b`), every value a `<Tag Value="…"/>` child; a few repos keep sets uncompressed, and Live reads those too. Live 12 renamed `MasterTrack` to `MainTrack` and Live 10 `ColorIndex` to `Color`; the rest of what the reader needs is stable from Live 9 to 12.
- **Times are beats.** A clip's `CurrentStart`/`CurrentEnd` are song beats (the `Time` attribute repeats the start); `Loop/LoopStart`, `LoopEnd` and `StartRelative` are the clip's content beats for a warped audio clip or a MIDI clip, and **seconds into the file for an unwarped audio clip** (DawVert multiplies them out through the tempo; the sets confirm it: an unwarped clip of 64 beats had `LoopEnd` 31.3 with a 31.3-second file). `HiddenLoopStart`/`HiddenLoopEnd` are the loop brace as last shown, not what plays. A locator's `Time` is beats. Automation events' `Time` is beats, and the event at `-63072000` (two years before the song) is the parameter's value before any point.
- **The time signature is an enum**: numerator = value mod 99 + 1, denominator = 2 to the power of (value div 99), so 201 is 4/4, 200 is 3/4, 302 is 7/8. It sits in the master's `TimeSignature` and its changes in the master's `AutomationEnvelopes` as `EnumEvent`s whose `PointeeId` is the `TimeSignature/AutomationTarget` id (10 in every set seen; the tempo's is 8). Tempo automation is `FloatEvent`s on the `Tempo` target, and Live ramps between points.
- **Warp markers** are `SecTime` (seconds into the file) by `BeatTime` (content beats); Live writes a last marker a thirty-second note past the real last one so the slope carries on. A set's loops from a 120 bpm pack in a 124 bpm set show it: `LoopEnd` 16 beats, markers 0→0 and 8.000023 s→16 beats, so the file plays 3 % fast in Live.
- **Levels**: `Mixer/Volume/Manual` is linear gain with 1 at 0 dB and 1.99526 (+6 dB) the top; a send at 0.000316 (−70 dB) is off; `Speaker/Manual` false is the mute (there is no mute tag). `Pan/Manual` is −1 to 1. `SampleVolume` on a clip is its gain, `Fades/FadeInLength` and `FadeOutLength` beats; `PitchCoarse` semitones and `PitchFine` cents transpose a clip.
- **Routing**: `TrackGroupId` names the `GroupTrack` a track sits in (−1 for none); `AudioOutputRouting/UpperDisplayString` says "Group", "Master" or "Main". `Mixer/Sends/TrackSendHolder` are in the order of the `ReturnTrack`s. A `MidiNoteEvent` has `Time` and `Duration` in content beats, `Velocity` 0 to 127 as a float, `IsEnabled`; the notes sit under `Notes/KeyTracks/KeyTrack`, each with its `MidiKey`. The arrangement's clips are `MainSequencer/Sample/ArrangerAutomation/Events/AudioClip` on an audio track and `MainSequencer/ClipTimeable/ArrangerAutomation/Events/MidiClip` on a MIDI track; the session view's are under `ClipSlotList`.
- **Colors** are an index into Live's palette of 70 (constants/liveColors.ts, DawVert's `ableton.dset`), five rows of fourteen from bright to dark, with white, grays and black among them.
- **Sample paths**: `SampleRef/FileRef/RelativePath` is relative to the project folder (and starts with `../` when the file lives outside it, as a `Downloads/` file does) with `Path` the absolute one; Live 9 writes the relative path as `RelativePathElement` parts plus `Name`. The set carries no audio.

## Reaper's project format, as Reaper 7.82 reads it (2026-10-22)

From writing `.rpp` files and having Reaper open them under Xvfb (`bun run interop:rpp`, scripts/interop/rpp.ts and rpp.lua), with its API as the witness:

- **The time signature on a tempo point counts only with the flag after it.** A `<TEMPOENVEX` point is `PT <seconds> <bpm> <shape> <sig> <sel> <flag>`, `sig` being `(denominator << 16) | numerator`; written as `PT 8 100 1 262147` alone, Reaper kept the line as it was but reported the point's time signature as −1/−1, and wrote 4/4 bars on. With ` 0 1` after the sig (as Reaper's own files carry) it took 3/4. `utils/rpp.ts` writes the flag; `utils/rppRead.ts` honors the sig only with it, as Reaper does.
- **The pan envelope is stored the other way up from the pan knob.** A `<PANENV2` point of −0.6 pans the track to the right (+0.6 in `D_PAN` terms): the harness renders the track with the envelope driving it in read mode and the right channel comes out louder. `GetTrackUIVolPan` does not tell: it returns the knob even in read mode. The writer negates the lane's values, the reader negates them back; the volume envelope (`<VOLENV2`) is plain linear gain.
- **A MIDI take's ticks go through the project's tempo map** (`HASDATA 1 <ppq> QN`; each `E`/`e` line and each `<X` block advances the clock) unless `IGNTEMPO 1 <bpm>` holds it to its own tempo; the item's `POSITION` is seconds. Notes written as ticks from the item's start through Dawn's grid land where Dawn had them across a tempo change.
- **An item's `VOLPAN` first field is the item's volume** (`D_VOL`), not the take's; the take's own volume is a separate value Reaper reports as 1 when the file carries only the item's.
- **Folders:** `ISBUS 1 1` on the folder track, `ISBUS 2 -1` on its last child (−n closes n levels); `MAINSEND 1 0` on every track still; a receive is `AUXRECV <source track index> <mode> <volume> …` on the receiving track, mode 0 post-fader and 3 pre-fader (post-FX), which Reaper reports as `I_SENDMODE` 0 and 3.
- **Colors** are `PEAKCOL 0x1000000 | (b << 16) | (g << 8) | r` on Linux (and Windows); Reaper's `ColorFromNative` gave the RGB back as written. (macOS keeps RGB the other way round; a file moved between platforms shows its colors swapped, a known Reaper quirk not handled here.)
- **GUIDs are optional:** a `<TRACK` or `<ITEM` without `TRACKID`, `IGUID` or `GUID` lines opens fine; Reaper assigns them and writes them on save.
- **`Main_openProject("noprompt:" .. path)`** opens without the save-changes prompt; **`Main_OnCommand(42230, 0)`** renders with the current settings and closes the dialog, the settings set through `GetSetProjectInfo` (`RENDER_BOUNDSFLAG` 0 with `RENDER_STARTPOS`/`RENDER_ENDPOS`, `RENDER_FILE` and `RENDER_PATTERN` through the `_String` form, `RENDER_FORMAT` `ZXZhdxgAAQ==` for 24-bit WAV); **`GetSetProjectNotes(0, false, "")`** returns the notes as its one value; **`GetTrackUIVolPan`** returns (ok, volume, pan).

## Effect 4 on the client costs the page that imports it about 11.6 kB gzip, inlined (2026-10-30)

Measured on the song page's chord-draft class pilot (docs/effect-adoption.md
"Decision record"): deep imports of `effect/Effect` and `effect/Fiber`
for `runFork`, `Fiber.interrupt`, `Fiber.await`, `tryPromise`, `ensuring`,
`catch` and `orElseSucceed` grew the page's own node from 57.0 to 68.6 kB
gzip; no shared chunk appeared and no other page changed. So Effect's
client cost lands on the page that imports it, once, and further uses on
the same page are nearly free. Things the pilot confirmed on the way:
`Effect.runFork` starts the fiber synchronously (a `$state` write in the
program's first step is visible right after the call); a plain
`tryPromise(thunk)` wraps failures in `Cause.UnknownError`, so keep the
original error with `{ try, catch: (e) => e }`; the thunk gets the
AbortSignal only when it declares the parameter; `ensuring` cleanup runs
on interrupt too, so an interrupted run's cleanup must be idempotent with
what Cancel writes; `Effect.catch` sees typed failures only, so a throw
inside `Effect.sync` rejects the run instead. The rewritten class was
kept out of the tree that day and adopted on 2026-10-31 together with the
song check's retry and the alignment's timeout: the three cost 14.3 kB
gzip on the same node (60.2 → 74.5), so the runtime is about 11.6 kB and
each further pipeline about 1.3 kB. Learned in those two conversions:
**Effect's default clock runs on `setTimeout`**, so Vitest's fake timers
drive `Effect.timeout`, `Schedule.spaced` and `Effect.retry`
(`vi.advanceTimersByTimeAsync(10_000)` per wait, no test clock, no extra
flush); `Effect.retry({ schedule, times, while })` applies `times` as
`attempt <= times`, so `times: N - 1` gives N attempts in all, and `while`
may return a boolean or an Effect of one; `Schedule.spaced`,
`Effect.timeout` and the rest take `Duration.Input` (a number of
milliseconds, `"10 seconds"`, `Duration.seconds(10)`); a plain-object
failure (`{ status: 409 }`) reaches `runPromise`'s rejection as the same
object; `Effect.catchIf` has an optional third `orElse` for the errors the
predicate does not match; `Effect.callback`'s register function is typed
with `this: Scheduler` beside `(resume, signal)`; a synchronous throw
inside `Effect.map` is a defect that `orElseSucceed` does not catch, so a
fallible pure step that used to sit inside a try/catch stays inside the
`tryPromise` thunk.

## A popover opened during `contextmenu` survives the button's release in Chromium; one with an automatic width shrinks instead of flipping (2026-10-31)

Moving the waveforms' right-click menu onto a native popover (PointerMenu,
a ContextMenu anchored to a hidden trigger at the pointer) raised two
questions, both answered by measuring in headless Chromium rather than by
the spec.

The HTML spec's light-dismiss steps read as though a popover shown while
a pointer button is down is hidden again at `pointerup` (the "popover
pointerdown target" is null, so the release "matches" and hides
everything). It is not: a popover opened synchronously inside a
`contextmenu` listener, in a microtask, in a `setTimeout(0)`, or in the
`pointerup` listener itself all stayed open after `mouse.up` (probe in
the session's scratchpad, five variants). So the gesture components keep
firing `oncontext` from `contextmenu` and `click`, and the menu opens on
mount.

CSS anchor positioning with `position-area: bottom span-right` and
`position-try-fallbacks: flip-inline` never flipped at the viewport's
right edge: a popover with an automatic width is sized to the inset area
beside the anchor, so at 58 px from the edge it rendered 58 px wide with
every word on its own line, and nothing overflowed to trigger the
fallback. A `min-width` (the menu's `min-w-56`) makes it overflow, and
then it flips. A pointer-anchored popover needs a minimum width.

Also: Playwright's `page.mouse.click(x, y, { modifiers: ["Meta"] })` sent
no modifier flags on this Linux Chromium (metaKey and ctrlKey both false
on pointerdown, pointerup and click), while `locator.click({ modifiers })`
and `keyboard.down("Control")` around the click did. A ⌘-click probe
"failing" was the harness, not the app.

## bun left eight nested copies of `@sentry/core` in node_modules, and the dev server served every one (2026-10-31)

Kevin saw the song page's Stem Player "hang" on the dev server after the
breakup release. Measured with Playwright (time to the first stem row,
script requests): the current tree loaded 1,742 scripts and showed the
rows at 2.8 s warm; a fresh `bun install --frozen-lockfile` of the same
lockfile at v0.201.2 in a worktree loaded 663 and showed them at 2.2 s;
over the exe.dev proxy from a browser, three times the requests is the
hang. The difference was not the code: `find node_modules -path
'*/@sentry/core/package.json'` found eight copies of the one version
(11.9.0), nested under `@sentry/sveltekit`, `svelte`, `browser`,
`replay`, `replay-canvas`, `feedback` and `cloudflare`, each a separate
module graph of 174 files to the dev server (Vite serves node_modules
unbundled except what its optimizer prebundles). The lockfile had not
changed; some earlier install left the nesting behind, as the vite-plus
bump did (the entry above). `rm -rf node_modules && bun install
--frozen-lockfile` left one copy and the dev page back at 663 scripts.
Production is bundled and was unaffected (first stem row at 0.8 s). A
dev-server page that feels slower than it should: count the scripts and
the copies first.

## The in-app markdown editor escapes a line's leading pipe and asterisks; a chart parser has to read them through (2026-10-31)

woof-editor's Rendered view serializes a chord grid typed as `| F | G |`
back to markdown as `\| F | G |` (a leading pipe would otherwise start
a table), bold footnote marks as `\*\*`, and brackets as `\[`: three of
the band's five stored charts carried the escapes, and `chordChartBars`
read an escaped grid as null (a lyric line) with no warning. The same
mechanism emptied the Releases page in 0.31.0 (the `\[x.y.z\]`
entry above). Any parser of text people edit in the app must strip
markdown's escapes (`\\([\\\`*_{}[\]()#+\-.!|<>~])`) before reading, as
`chordChartBars` now does; the seed files in scripts/user-docs never
carry them because nobody edits them in the app. Found by running the
production parser over the stored charts on dev (the bench's Study 14
had measured its own transcriptions, written in the parser's dialect).

## A remote form's dirty fields survive `clearForm`, and a dirty field with no stored value renders empty (2026-10-30)

SvelteKit 3's `form()` keeps, beside the stored values, a set of DIRTY
field names (every field the person typed in, `handle_input`), and the
field spread's `value` getter is `read(fallback)`: the stored value, else
the default passed to `.as(type, default)`, EXCEPT when the field is dirty,
when it is `undefined` → `""` (`src/runtime/form-utils.js`, `read`). The
intent is that a field someone emptied stays empty instead of springing
back to its default. Our `clearForm` set the store to `{}` but could not
touch the dirty set, which only a native `reset` event on the form element
clears (`handle_reset`) or a new element attaching. So in every edit
popover: type in a field, save (the popover closes), reopen: the field is
blank while its neighbors show the saved values, and a second save writes
the blank. Found by the headless pass over the song page's Details tab
(Description emptied by the second save); the markup had been the same
since before the day's refactor, so this was live in production. Fix:
`clearForm(form, element?)` also calls `HTMLFormElement.prototype.reset`
on the element (the prototype, as SvelteKit does, against DOM clobbering);
`SongDetails` binds its form element for it, and the project, blog post
and docs settings popovers pass theirs from `onbeforetoggle`. The remote
form itself resets the element after a successful submit, which is why
the first save looked right and only the reopen showed it. The inline
short-link editor (`ShortLinkRow`) unmounts its form when closed, so it
cannot reset it before it renders; a field typed in, canceled and reopened
there shows blank until saved (minor, left).

## `event.url` inside a remote `query` throws (2026-10-30)

`getRequestEvent().url` inside a `query()` fails with SvelteKit's
`remote_request_property` ("Cannot access event.url in a query"): queries
can be batched and have no URL of their own. `songViewerOf` read it for
the `?share=` code, so the Docs panel's History ("Could not load the
history: Internal Error") and every other query gated by it failed for
everyone, since 2026-10-28. Commands and forms may read it. Fix: a
`requestUrlOrNull` helper (try/catch around `event.url`) and
`shareCodesFrom(url | null, cookies)`: inside a query the cookie set on
the visit with the share link stands in for the URL. Found by the same
headless pass; the dev server's log named the line.

## No tracker follows a free tempo well enough to chart it alone (2026-11-10)

stem-bench Study 39 ran eight downbeat systems over 48 Winterreise
performances with annotated bars (the free-tempo proxy until Kevin's
demos arrive) and three steadily drifting 78s. Two opposite failures:
Beat This with its minimal peak-picking follows the rubato (the big
model finds 86 percent of the annotated downbeats within 70 ms) but
places a half bar on 14 of 48 and a strict bar on 6; every Dynamic
Bayesian Network, Beat This's own included, holds a bar length (24 of
48 strict) and loses the beats under it (recall 0.54, madmom 0.37 to
0.45 across four transition penalties). On steady drift madmom is best
by a wide margin, as on full-band material. No system is chartable
(recall ≥ 0.8 at the bar or the half bar) on more than 11 of 48, so the
bench adopted no free-tempo tracker; the app's free-tempo path waits
for the draft-format study (two chords a bar) on Beat This's bars and
for real demos. The small Beat This model loses 0.16 of recall on the
1933 recording where the big one loses 0.03: on poor audio the model
size matters more than the postprocessor.

## Beat This small carries the automatic draft, and the bench's ONNX export was the right weights at the wrong window (2026-11-11)

stem-bench Study 41 drafted the ten modern songs on Beat This's bars as
read. The small checkpoint's drafts are within two roots of madmom's on
all ten (eight identical, two better; corrected 2026-11-13 from seven) with none confidently wrong, so
the app's one-tracker rule passes and the automatic chart ships on
Beat This small alone for full-band material. Two of its ten bars were
half bars and cost nothing. The label rule needs one change: beats per
bar of 6 is 6/8 with the tempo divided by three (143 / 3 = 48 on
gravity, the declared tempo), not 4/4. Of the three draft holds, the
detected-grid hold holds every automatic draft and is not a filter, the
drift hold holds 17 of 46 tracker-bar drafts (16 at a metrical fold)
and comes out, and the thin-transcription hold fires on nothing in the
modern or guitar material and keeps its Study 34b evidence. The 10 MB
ONNX export the tempo plan pointed at has weights identical to the
torch checkpoint but its attention breaks past 300 frames; run in the
5-second chunks that forces, it is a different tracker from the
30-second model the census measured (downbeat agreement 0.51 to 0.78).
The browser port must be an export that runs at 1500 frames, verified
against the package's logits.

## The small0 export is fixed, verified and fast enough for the browser (2026-11-11)

stem-bench Study 42 found the cause of the broken Beat This export in
the rotary position embedding's cache, which a tracer bakes at the
traced length, and produced two exports that do not have the problem:
one traced at the reference's 1500-frame window (9.9 MB) and one with
the cache off and a dynamic length. Both match the Python package's
frame logits to float32 noise, and the static one run through the
reference inference reproduces the package's beats and downbeats
exactly on all ten modern songs. Under ONNX Runtime Web's WebAssembly
backend it runs a 30-second chunk in 4.5 seconds single-threaded, about
9 seconds per minute of audio, so the bench recommends the browser
behind a lazy load, with ONNX Runtime on the server (about one second
per minute of audio at four threads) as the fallback. The port has four
parts: the log mel front end, the 1500-frame chunking, the minimal
peak-picking postprocessor, and Study 41's tempo and meter derivations.

## The steady share enriches for a wrong bar without separating; joining is a wash with one clear win (2026-11-11)

stem-bench Study 44 measured the two rules on the tracker's bars over
the 261-song census, the Woodward songs, the five dev recordings and the
Study 43 guitar takes. Joining adjacent half bars moves the tracker's
bar count toward the artist's count about as often as away (73 to 61
on the census), but it rescues a 6/8 song the tracker reads as bars of
three and six by turns, which the steadiness rule would otherwise
reject; the bench says keep it. The steady share at 0.6 removes 35
census readings of which 22 have a right bar at some fold, removes two
sound drafts and misses the one confidently-wrong draft on small0 bars,
and no alternative measure does better; the bench's judgment is 0.4,
enough to keep mop heart off the chart and nothing else. Mop heart is
not the small checkpoint's weakness: the big one fails it the same way,
and only a DBN postprocessor reads it steadily, at half the declared
tempo. The bench's package readings match our stored counts on all
five dev recordings.

## Two cells a bar buy nothing where chords change by the bar; the guitar gap is chord quality (2026-11-11)

stem-bench Study 43 drafted twelve GuitarSet takes and eight Winterreise
songs on Beat This small0's bars twice, as read and with each bar split
at its middle beat. The guitar sheet that had produced every confidently
wrong guitar draft turned out to be one chord a bar with repeats, and on
the tracker's bars as read its roots are already right on most takes;
what holds the drafts below good is chord quality (a seventh and two
minors written as plain roots), a question for the drafting prompt and
the per-bar hints. On the lieder the half grid lifted roots from a median
of 0.36 to 0.58 and left every song wrong, at twelve percent more input.
The bench recommends drafting on the tracker's bar as read, which is
what the generated draft does. One Winterreise song drafted good on
small0's bars with nothing typed, where madmom's bars had scored
eighteen of forty-one.

## The prompt's rock clause costs chord quality on jazz-flavoured sheets, and the hint model has no half-diminished (2026-11-11)

stem-bench Study 45 traced the quality loss on the dense GuitarSet sheet.
Most of it sits on bars where ChordMini's hint was already wrong (the
model does not hear the half-diminished there; its vocabulary does carry
the label, a correction the bench made the same day); the rest is the
model's power-chord fallback on thin takes. Replacing the system prompt's "think
like a rock musician" clause with a style-neutral instruction about
quality, and nothing else, lifted qualities on six of ten paired takes,
lowered one, turned the only confidently wrong draft on the tracker's
bars good, and left the ten modern songs' classes unchanged; it did not
stop the power chords. By the registered rule the bench reports without
a recommendation; its labelled judgment favours the clause
(docs/bench-note-quality-clause-2026-11-11.md).

## The hint's root is trustworthy on strummed material; its sevenths and diminished qualities are not (2026-11-11)

stem-bench Study 46 scored the ChordMini per-bar hint against the lead
sheet over all 360 GuitarSet excerpts. On rock-shaped comping the root
is right 95 % and the quality family 83 %; on jazz-shaped comping 66 %
and 56 %. By quality, on comping: major 77 %, minor 63 %, dominant 41 %,
diminished 2 %. On a single melodic line the hint votes N.C. on 56 % of
bars. The bench recommends the prompt treat the hint's root as reliable
and its quality as advisory for sevenths and diminished chords, the
sentence to be tested in a paired study
(docs/bench-note-hint-ceiling-2026-11-11.md).

## Telling the model the hint's quality is advisory changes nothing (2026-11-12)

stem-bench Study 47 put Study 46's finding into the hint sentence and
drafted the 22 paired items again: 17 of 22 drafts unchanged in root and quality counts (corrected 2026-11-13 from 19; four moved by one position and one by two), the half-diminished in the same seven of twelve, the
modern songs unmoved. The quality lost on jazz-shaped guitar is not lost
by deferring to the hint; the prompt studies have moved what a prompt can
move, and the remaining gap is in the transcribed notes.

## A transcribed bass line is not right often enough to show a bassist, yet (2026-11-12)

stem-bench Study 48, on six of Kevin's songs with MIDI truth (598 bars):
Basic Pitch writes a third of bass notes an octave up (all upward, the
second harmonic), and a bass-range, lowest-note, one-at-a-time filter
removes most of that for free. What remains is onsets: one note in five
missed and a fifth to a half again as many extra onsets as the part has,
so only 25 % to 39 % of bars are entirely right on five songs and 71 % on
the one steady eighth-note part. pYIN fixes the octave and loses notes;
not a fix. (Corrected 2026-11-12: this entry first named merging
same-pitch re-triggers and a ghost-note floor as the next lever; Study
49 tested both and recommends neither, next entry.)
(docs/bench-brief-bass-transcription-2026-11-12.md, the bench's answer).

## Basic Pitch's chord thresholds are right for bass; no filter rescues the bass line (2026-11-12)

stem-bench Study 49, same six songs: 32 settings of `outputToNotesPoly`
from one set of posteriors. Lowering the onset threshold, the frame
threshold or the minimum note length makes the written bass line worse
on every song (a 6-frame minimum finds the short notes and adds more
extras than it finds). `melodiaTrick: false` helps on all six songs and
`inferOnsets: false` slightly; together 39.0 % to 45.2 % of bars right
on the mean, under the 10 points the bench registered for a
recommendation. A re-trigger merge and an amplitude floor each help one
song and cost another real notes: neither recommended. The extras are
not mostly re-triggers (30 %; nothing sounding 23 %, wrong subdivision
18 %). What is left is the grid and short legato notes
(docs/bench-brief-bass-transcription-2026-11-12.md, follow-up).

## The bass line is limited by the transcription, not the beat grid (2026-11-12)

stem-bench Study 50: the same Basic Pitch notes graded on the composer's
own grid (from Kevin's session MIDI) score the same as on the tracker's,
slot-level F within 0.01 on all six songs. The tracker's beats are in
the right place; it drops 6 % to 16 % of them and misplaces bar lines in
5/4 and 3/4 (Downline 48 % right, Mop Heart 18 %), which matters to a
readable chart and not to the notes. A per-bar sixteenth-or-triplet
choice invents triplet bars at fast tempos; choosing once per line does
not (docs/bench-brief-bass-transcription-2026-11-12.md, second
follow-up).

## Showing only "trusted" bass bars does not rescue the line yet (2026-11-12)

stem-bench Study 51: trusting a bar when a second reading writes it
identically. Agreement between Basic Pitch settings barely filters (the
bars that survive are 48 % right; they share one model output).
Agreement with pYIN lifts shown bars from 41 % to 64 % entirely right
but shows a quarter of the bars and fails where both miss the same
notes. Trust by agreement is bounded by the second reader's own
accuracy (docs/bench-brief-bass-transcription-2026-11-12.md, third
follow-up).

## Correction: the bass truth was missing notes; and a bass model that reads far better than Basic Pitch (2026-11-13)

The four bass entries above (2026-11-12) were measured against MIDI
truth that had lost back-to-back notes of one pitch to a bench parser
defect, 1 % to 18 % of each song's notes. Re-run on the corrected truth
their verdicts hold and their numbers move: Basic Pitch's best line is
48.4 % of bars right (not 45.2 %), its extra onsets are 8 % to 32 % of
the part's (not a fifth to a half), half of them re-triggers, and the
"nothing sounding" extras were real notes. stem-bench Study 52 then ran
`hf_midi_transcription`'s bass checkpoint on the same stems: no octave
errors at all, a third of the extra onsets, bars right 53, 39, 51, 82,
74, 87 % against Basic Pitch's 36, 32, 76, 42, 63, 40 %, three songs
over the bench's bar for showing the line. Not yet recommended by the
bench's rules (one song lower because the model hears editing debris
the sampler rendered into the stem, one where every reader fails), but the direction is clear: a
monophonic note model for bass stems
(docs/bench-brief-bass-transcription-2026-11-12.md, fourth follow-up).

## MuScriptor reads bass stems best of all; two note models now beat Basic Pitch (2026-11-13)

stem-bench Study 52, arm 2: MuScriptor `medium` constrained to electric
bass writes 55, 48, 85, 70, 75, 89 % of bars entirely right (mean
70.5 %) against the `hf_midi_transcription` bass model's 64.3 % and
Basic Pitch's 48.4 %, with one octave error in 1,973 notes, and passes
the bench's registered test for replacing Basic Pitch as the bass
reader. Not showable on every song yet (Peaceful Dreams, Interbellum).
Its weights are non-commercial and it runs at four times real time on
CPU; Mirelo's paid successor is untested. The E1 floor in the bench's
bass constraint removed real notes on a part that goes to C1: these
readers do not need it
(docs/bench-brief-bass-transcription-2026-11-12.md, fifth follow-up).
