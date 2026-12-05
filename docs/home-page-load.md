# The home page's load

Kevin, 2026-12-04: "the home page must load quickly and not hang". This
is the record of what the page costs to open, what was changed, and how
it is measured. The tool is `bun run perf:routes` (`PERF_ROUTES=/`),
described in docs/machines.md, "On production, before and after".

## What a first visit fetched

Measured on production, headless Chrome on the dev VM, medians of five
runs ("desktop") and three ("phone": Lighthouse's mobile throttling, 1.6
Mbps and a CPU four times slower):

| Release  | What changed                                   | Fetched | Usable, desktop | Usable, phone |
| -------- | ---------------------------------------------- | ------- | --------------- | ------------- |
| v0.288.0 | (the starting point)                           | 16.2 MB | 1.2 s           | 8.7 s         |
| v0.290.0 | the demo songs load when reached for           | 2.0 MB  | 1.2 s           | 8.6 s         |
| v0.292.0 | the demos mount as they near; a lighter Sentry | 0.65 MB | 0.65 s          | 3.9 s         |

"Usable" is when the song player's Play has been hydrated. The last row
is from the dev branch's preview deployment (a production build, the
staging data), to be read again on production after the release. On the
same preview the long tasks while the page loads fell from 556 ms to
none on the desktop profile and from 2.6 s to 0.3 s on the phone one,
and first paint on the phone profile from 4.8 s to 3.3 s. The lighter
Sentry shows on every page: `/tuner` is usable at 2.4 s on the phone
profile where it took 3.1 s, with 44 kB less script, and `/metronome`
fetches 237 kB of script where it fetched 281.

On production after the release (v0.292.1, 2026-12-05, the same script):
the home page is usable at 0.70 s on the desktop profile and 4.5 s on
the phone one (1.27 s and 8.7 s before), paints at 0.52 s and 3.5 s,
spends 26 ms and 0.9 s in long tasks (556 ms and 2.6 s), and fetches
0.65 MB, 433 kB of it script (703 kB). `/tuner` fetches 337 kB of script
(381) and `/metronome` 237 kB (281). The phone figures were taken while
another job ran on the VM and are a little worse than the preview's.

## The audio (v0.289.0 to v0.290.0)

Fourteen megabytes of the 16 were the featured song's stems, fetched and
decoded as the page opened. Neither demo that plays them fetches
anything now until a visitor reaches for it, and the song player then
streams. The record is docs/stem-streaming.md, "The home demo" and "On
intent".

## The script (v0.292.0)

What was left was script. The page's own module held every demo on it,
seven below the song player, with their engines:

| A first visit's script, gzip | Before | After  |
| ---------------------------- | ------ | ------ |
| Shared by every page         | 221 kB | 221 kB |
| The home page's own, at load | 366 kB | 133 kB |

All of it had to be downloaded, parsed and hydrated before the top of
the page could be used: 2.6 s of long tasks on the throttled profile,
0.4 s on the desktop one.

- **`LazyMount.svelte`** holds a place on the page for a component and
  fetches its module when the place comes within a screen of the
  viewport (`utils/nearViewport`, an IntersectionObserver with a margin
  of one viewport, told once). The Idea Recorder demo, the Dawn demo,
  the documents demo, the tuner and the metronome, the drum machine, the
  piano and the chord player are mounted this way; the song player at
  the top is the page's own.
- **The place is held at the demo's height** (`HOLD` in
  `src/routes/+page.svelte`, measured at nine widths from 360 to 1920
  px), so the page does not move under a reader when a demo arrives:
  scrolled top to bottom, the page's height changes by 17 px at 1280 and
  116 px at 390, and the layout shift recorded is 0.02 and 0.01.
- **The engines' warm-ups** (a kit's samples, the piano's) are still
  asked for when a demo is in view; their modules now come with the
  demos, by dynamic import, not in the page's own script.
- **The tuner** loads its machine when the browser is idle after the
  tuner itself has mounted, which is as it nears the screen.
- **The loaders are in the page's script block** (`LOAD`), not in the
  template: Fallow does not see a dynamic import written inside a
  template expression and calls the component unused.

What it gives up, knowingly:

- **The server no longer draws those seven demos.** Their headings and
  the page's words are drawn as before; the widgets arrive with their
  script. A reader without script sees their places empty.
- **A jump straight to a demo waits for it.** Scrolled to at once on the
  throttled profile, the tuner's first press took 0.9 s to listen (it
  answered "Starting…" in 6 ms), where a tuner already on the page took
  0.1 s: its script, its machine and its neighbors' are fetched
  together at that moment.

## Sentry's script (v0.292.0)

Sentry's browser client was 147 kB gzip of the 221 kB every page
shares (153 kB on 11.20.0): two thirds of the script a page needs before
it can be used. Two causes, two changes:

- **Four modules imported the whole SDK dynamically**
  (`await import("@sentry/sveltekit")` in the stem engine, the sampled
  drum kits, the upload-drop report and the machines' bridge, so that
  the server and the tests never load it). A dynamic import hands back
  the module's whole namespace, so the bundler could drop nothing from
  it: feedback, the replay canvas, profiling and every tracing
  integration stayed in the shared chunk though nothing uses them. They
  now import `#lib/utils/sentryBrowser.js` that way, a module of ours
  that names the two calls they make, and a test forbids the other form.
- **Session replay is fetched when the browser is idle**
  (`startReplay` in `src/hooks.client.ts`, a dynamic import of
  `@sentry/replay`, a direct dependency pinned to the SDK's version for
  that). An error is reported at once as before; its replay follows when
  the replay has loaded. An error in a page's first moments has no
  replay.

| Script shared by every page, gzip | Before  | After  |
| --------------------------------- | ------- | ------ |
| At load                           | 227 kB  | 136 kB |
| Sentry's part of it               | 153 kB  | 59 kB  |
| Replay, when idle                 | (in it) | 40 kB  |

Checked on the dev server with Sentry's envelopes answered by the probe
(`.screenshots/sentry-alive.mjs`; nothing reaches Sentry): an error
thrown as the page settles is sent 23 ms later, its replay 4.5 s later;
a second error after a click, and its replay, likewise.

## What is left

- **The song player's own script,** 133 kB gzip, is the page's first
  demo and stays.
- **Sentry's 59 kB** is its core, the SvelteKit glue and browser
  tracing (`tracesSampleRate: 0.2`).
