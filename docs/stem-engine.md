# How the StemEngine works

A plain-language tour of `src/lib/audio/engine.svelte.ts`, the class behind
the multi-stem player. About 350 lines with no dependencies beyond the
browser's Web Audio API. The reference for its surroundings (sections,
timeline, position formats, memory limits) is docs/audio-engine.md.

## The graph

One `AudioContext` at 32 kHz. Each stem gets a `GainNode` that feeds a
master `GainNode` into the destination. That is the whole signal chain: no
effects, no analysers on the playback path. The context is created lazily on
first use, since it must never run during server rendering.

## Why 32 kHz

Decoded audio lives in memory as float samples: about 128 KB per second per
channel at that rate, so a four-minute stereo stem is around 60 MB. Decoding
into a 32 kHz context roughly quarters the memory of 44.1 kHz stereo while
sounding fine for review, and memory, not bandwidth, is the binding limit
with 32 stems allowed per song.

## Loading

`load()` first seeds every row from the manifest, using the duration,
channel count and waveform peaks recorded at upload, so rows and waveforms
appear at once, dimmed and marked "decoding". Then it fetches and decodes
three files at a time: more in flight only raises peak memory without
finishing sooner. Each file is the AAC playback rendition where one exists,
about a tenth of the source WAV. After decoding, a dual-mono file whose left
and right samples match collapses to one channel (`lib/audio/mono.ts`).
Play enables only once every stem is ready, because a partial mix is not
the song.

Since 2026-11-09 the rows are on the page before the engine starts:
`StemPlayer` calls `engine.prepare(manifest.stems)` as it is created,
which seeds the same placeholder rows (and the song's duration) without
touching the AudioContext, so the server renders the transport and the
rows and the first paint has them; `load()` runs the same seeding again
before it fetches. The template therefore renders in the `idle` state
too, with a "Loading the stems…" status line until the effect that
starts the load runs after hydration. Before that the player area was
empty until the page's scripts had loaded (about 2 s warm on the dev
server, under a second on production).

## Sync

Web Audio source nodes are one-shot, so `play()` creates a fresh
`AudioBufferSourceNode` per stem, connects it to the stem's gain, and calls
`start(when, offset)` on all of them with the same `when`, a timestamp 50 ms
ahead on the context clock (`START_LEAD`). Every scheduling call lands
before that deadline, so the stems begin on the same sample by construction.
Nothing drifts afterwards because they share one clock.

## Transport

Pause records the current position, stops every source and cancels the
frame loop. Seek is the same stop plus a restart from the new offset.
Position is a Svelte `$state` field updated every animation frame from the
context clock, so components read `engine.position` directly and the
readout, playhead and section highlight follow without wiring.

## Mixing

Each stem has a fader up to 1.25 (`FADER_MAX`), a mute and a solo; the
effective gain folds those together, with solo winning over everything
else. Changes ramp over 15 ms with `setTargetAtTime` (`RAMP`), so faders
never click. The same effective gains can be snapshotted (`mix()`) for the
server-side MP3 mixdown, which is how "Download custom mix" reproduces what
you are hearing. The listener's own settings are kept in their browser
(`lib/audio/localMix.ts`); the song's default mix is a saved set of fader
levels (`stem.gain`).

## Small details

- `remove()` drops one stem without redecoding the rest; the track length
  shrinks if it was the longest.
- `dispose()` closes the context.
- On iOS, `play()` first asks for the media audio session
  (`playThroughSilentSwitch`) so the mix is heard through the ring/silent
  switch.

## Streamed mode (2026-10-12)

Everything above is the buffered mode. A song past the device's memory
budget (utils/stemMemoryBudget), or any song when the listener or the
site says so, plays streamed instead (docs/stem-streaming.md): a worker
decodes a twelve-second window around the playhead from each stem's AAC
rendition with the browser's AudioDecoder, and one AudioWorkletProcessor
(`static/worklets/stem-mixer.js`) sums every stem against a single sample
counter. The engine's public surface is the same: `mode` says which is
running, `buffering` says the counter is stopped for a window to fill,
`position` comes from the worklet's reports run forward on the context
clock, gains go to the worklet as messages with the same 15 ms ramp, and
`seek` bumps a generation so the old chunks are dropped. The context is
48 kHz in this mode (the renditions' rate), 32 kHz in the other. The
analyses that need whole buffers call `decodedBuffers()`, which decodes
the stems on demand when streamed. Where the browser has no AudioDecoder
(Safari before 26, Firefox on Android) the mode is never chosen, and a
streamed load that fails before it is ready falls back to buffered,
unless the song held whole is over the device's budget
(`stemMemoryBudget`): then it stops with the error and "Reload the page
to try again", since the fallback would end the tab (below).

## A load held for the listener (2026-12-04)

A page that shows a song nobody asked for (the home page's demo) does
not load it on mount. `defer(start, options)` hands the engine the
player's own load to hold and sets `lazy`; `want()` starts it, once,
when the listener reaches for the player. While `lazy`, `toggle()` on a
song that is not ready sets `playWanted` (and takes it back on a second
press), starts the context inside the gesture (`unlock()`, at the rate
`options` will load at) and calls `want()`; when the load settles,
`#loadDone` plays if Play was still wanted and clears `lazy`. A load
asked for outright (`load`) drops a held one. A player that is not lazy
behaves as before: `toggle()` on a song that is not ready does nothing.
The why and the numbers are in docs/stem-streaming.md, "On intent".

## What sits next to it

The waveform display is not inside the engine: peaks are computed at upload
and drawn on a canvas (`Waveform.svelte`), so the engine never has to walk
the buffers for drawing. Tempo, key and meter detection
(`lib/audio/analysis.ts`) run on the decoded buffers at upload, and the
Idea Recorder uses its own `AudioContext` for the level meter only.

## Pan (2026-10-14)

Every stem row has a pan knob beside the fader, as a Studio track does
(Kevin). `StemState.pan` runs -1 to 1; `setPan` ramps it over the same
15 ms as a fader. Buffered, a stereo buffer goes through a
StereoPannerNode (the Web Audio law: its own channels kept, the far one
leaning over); a mono buffer goes through a pair of gains into a
ChannelMerger instead, so it sits at unity in both channels at center as
it did before pans (a StereoPannerNode would put a mono source at 0.707
each side, a 3 dB drop on every mono stem) and the far channel falls
away on a sine as it turns (`monoPan`). Streamed, the mixer worklet
applies the same two laws per chunk (`panWeights` in
`static/worklets/stem-mixer.js`), ramped like the gain. The pan rides
with the mix everywhere a gain does: the listener's own mix in the
browser (`LocalMix.pans`, absent in older saves), the custom mix download
(`?stems=id:gain:pan`; the server's `panFilter` writes ffmpeg's `pan`
filter with the StereoPanner's stereo law, since the renditions are
upmixed to stereo first), and the song's saved default mix (`stem.pan`,
migration 0086, `DefaultMixSchema`, the manifest's `pan`). The original
mix's key includes a pan only when it is off center, so every song whose
stems are centered keeps the key it had and nothing re-renders.

## Meters (2026-10-15)

Every stem row and the master carry a level meter with a peak-hold mark
and a clip light that sticks until it is clicked (Kevin). The engine
keeps `levels` (per stem) and `masterLevel` as `MeterState`
(`src/lib/utils/meterLevel.ts`: the level shown, falling at 1.6 a second
once the signal drops; the hold mark, kept a second and a half then
falling; `clipped`, set by any peak at or over full scale and cleared
only by `resetClips`). A frame loop (`#meterStep`) runs while playing
and until the bars have fallen to rest. Buffered, each stem has an
AnalyserNode on its pan's output (what the stem puts into the sum, after
fader and pan) and the master's analyser sits after the master gain.
Streamed, the mixer worklet tracks each stem's peak as it adds the
stem's samples and the sum's peak per quantum, and posts them every
1024 samples (`levels`); the engine keeps the highest since the last
frame so a transient between frames still lights the clip, and scales
the sum's peak by the master gain, which is applied after the worklet.
`LevelMeter.svelte` draws the bar on a dB scale (−48 dB to unity;
amber from −6 dB, red at full scale), the mark as a thin tick, and the
light as a small square, red while a clip is held; a click resets that
stem's (or, on the master, everything's).

## Tints (2026-10-16)

An editor can tint a stem's row from its ⋯ menu, so a band tells its
guitars from its keys at a glance (Kevin: controlled, complementary,
restrained; no rainbow). The palette is `STEM_TINTS` in
`src/lib/constants/stemTints.ts`: eight hues at one middling lightness
and low saturation, stored by id on the stem (`stem.tint`, migration 0087) and shared with the song, so everyone sees the same rows. Only the
name and the waveform wear the color (`Waveform` takes a `color` prop
and sets it as the canvas's CSS color, which `draw` reads); the meter,
the knobs and the buttons stay as they are, so a tinted row is a hint.
A muted or un-soloed row drops its tint with its brightness. The
manifest carries `tint`, the engine keeps it on `StemState.tint`, and a
refreshed manifest re-tints in place (`retint`), as a rename relabels.

**Any color** (2026-12-02, Kevin's request of 2026-11-30): the tint row
ends in a round swatch over the browser's `<input type="color">`, as a
Dawn track's does (docs/multitrack-recorder.md "Track colors"); it
wears the stem's color once one is chosen. `stem.tint` is plain text,
so it holds a preset's id or a `#rrggbb` with no migration, and
`stemTintHex` gives a hex back as it is, so the row, the Stage, Dawn and
the DAW writers draw it unchanged. `StemTintSetSchema` takes a preset's
id, null, or six hex digits after a hash (`HEX_COLOR` in
`stemTints.ts`, either case in, lower case stored); anything else (a
short form, alpha, a name, `rgb()`, anything after the color) is
refused, which matters because the value is written into a style
attribute on every member's page. The picker saves on `change`, once a
color is committed; while it is dragged, `input` only previews:
`StemActions.preview` calls the engine's `retint` through the page's
`retint` option, and a save that fails puts back the tint the row had
before the preview. All ten swatches stay on one row: 20 px in a menu
256 px wide, and for a finger (`media-touch:`) 24 px in a menu 288 px
wide. The swatch is `AnyColorSwatch.svelte`, the
one Dawn's tracks and buses use. Unchosen it is a bright color wheel
with a plus on a dark dot: in the palette's own pastels it read as one
more preset and was missed (Kevin, the day it shipped).

## The Stage (2026-10-16)

A second view of the same mix (docs/visual-mixer.md has the design and
the phases): `MixerStage.svelte` draws every track as a puck on a field,
left to right its pan, up its heard level (the fader in dB plus the
track's own loudness relative to the loudest, from the stored `peaks`
through `utils/stemLoudness.ts`), and a drag writes both through the
`MixerModel` in `src/lib/audio/mixerModel.ts`, which wraps either this
engine (`stemMixerModel`) or Dawn's (`studioMixerModel`). The geometry is
`utils/stagePosition.ts`. `StemPlayer` keeps a Tracks / Stage toggle
(remembered in `localStorage` as `stemshovel.playerView`, read after
hydration) and swaps the rows for the stage; the timelines, the menu
snippet and the local mix work as before, since nothing but the view
changes. For the halos the meters carry an RMS beside the peak
(`MeterState.rms`, smoothed over 300 ms on the way down): buffered, from
the same analyser frame as the peak; streamed, the worklet sums the
squares it already mixes and `takePeaks` posts `rms` and `masterRms`
with the peaks.

### Undo for the mix (2026-10-16)

Both engines keep an undo step per gesture for mix moves, from the
rows, the Stage, the knobs or the keys alike (`utils/mixHistory.ts`: a
change that comes more than 400 ms after the last starts a new step,
with the state before it as the snapshot, so a drag or a held key is one
step). The stem engine holds its own stack of fader, pan, mute, solo and
master snapshots (`undoMix`, `redoMix`, `canUndoMix`, `canRedoMix`;
cleared by `clearMixHistory`, which the player calls once a load has the
listener's local mix on it, since that is the starting point and not a
move). `StemPlayer` binds ⌘Z and ⌘⇧Z on the window (outside text
entry, when the player has the keys) and the Stage's strip offers the
two buttons. Dawn's mix moves join its existing arrangement history
(`#commitMixGesture` before `#commit`), so its Undo button and ⌘Z step
through edits and moves alike; effects sliders join too.

## The click (2026-10-17)

A metronome in time with the stems (Kevin: easy and intuitive, right
from the player, only when the song's tempo is defined). `StemClick`
(`src/lib/audio/stemClick.svelte.ts`, one per `StemPlayer`) is not the
page's metronome engine: it schedules its own oscillator clicks on the
stem engine's context, at the context time the engine says each song
second sounds (`engine.clockAt(seconds)`: buffered, `startedAt + (seconds
− offset)`; streamed, the worklet's last reported counter run forward, or
null while buffering). Each beat comes from the song's grid through
`nextBeatAt` in `measures.ts` (the first beat line at or after a second,
through tempo and meter changes, the bar's first beat accented), so a
seek, a pause or a settings save that moves the tempo re-plans the
beats from the playhead: the lookahead loop (`lookahead.ts`) notices the
clock's origin move and drops what it had queued. The click goes to the
destination through its own gain, outside the master and the mix
downloads. The Transport shows the button only when the player has a
grid, with a level knob beside it while it is on; the level is
remembered per browser, on/off is not (a click nobody asked for is a
shock). The dev hook `window.__click` carries it for the browser test
(`tests/e2e/click.spec.ts`).

**The plan reads the clock, never the last frame (2026-11-12).** When the
origin moves, the plan starts from the playhead. That is `engine.playhead()`,
the position computed from the context clock at that instant, not
`engine.position`, which is the same value as of the last animation frame.
At a loop's turn the scheduler's 25 ms timer can fire before the next frame,
while `position` still sits at the loop's end; planning from it put the next
beat past the loop, and the click was silent for that whole pass and came
back at the next turn (Kevin, looping a section with the click on). A
background tab, where frames stop, made it certain. `stemClick.svelte.test.ts`
turns a loop with a stale position and counts the clicks.

## Loop (2026-10-17)

A stretch of the song can be selected and looped (Kevin: a section's
button highlights it across every row; Loop toggles; nothing selected
loops the whole song; a hand-drawn stretch is the secondary way). The
engine holds `loop` (the selection, `{start, end}` or null) and
`looping` (the toggle); the region that plays round is the selection,
else the whole song (`#region`). Buffered playback runs in **passes**
(`#passes`, as Dawn's engine does): a pass schedules every stem's source
from `from` at context time `when`, and a loop's pass also stops them at
the region's end; half a second before that end the tick queues the next
pass from the region's start at exactly that moment, so the seam is
sample-exact. `#currentPosition` and `clockAt` read the pass that has
begun. Streamed, the seam is a seek (the worklet re-primes at the start,
a short gap), and the worklet's `ended` becomes a seek to the start when
looping. A selection made while looping and playing, or the toggle
itself, re-plans from the playhead (`seek` to where it is: a 50 ms
restart); turned on with the playhead outside the selection, playback
goes to its start, and from past the selection's end the song plays out.
`SectionTimeline` selects a block on click (again clears) and seeks to
its start; `Waveform` draws the band (`range`) and turns a drag of more
than 4 px into `onrange` (the click after it does not seek); `MidiRoll`
and the comment row's waveform draw the band too (the row's
`TimelineSource` gained optional `loop` / `setLoop`). The Transport's
Loop button and the L key toggle; Escape clears the selection. A load
clears both.

### Letting go of a selection, and Play in a loop (2026-12-08)

Three rules from Kevin's pass over the player:

- **A click on a row's timeline lets go of the selection** and goes
  there (a stem's waveform, a MIDI stem's roll, the Comments row). The
  lanes say how a seek was asked, `onseek(fraction, "click" | "key")`,
  and the rows pass a click on as `engine.seek(seconds, { deselect:
  true })`, which clears `loop` before it plans, so playback is planned
  once and not twice. The lane's keys (the arrows, Home, End) move the
  playhead and keep the selection, as does every other seek (a comment's
  Go to, a typed position, the Home key). A ⌘-click still opens the
  row's menu and clears nothing.
- **Escape lets go of the selection** from anywhere on the page but a
  text field, a focused row included (the Transport's window listener,
  as before; a test now holds it).
- **Play with a stretch looping starts in the stretch.** `play()` moves
  the playhead to the region's start when it is outside the region
  (`loopPlayStart` in utils: inside, the playhead stays, so pause and
  Play go on from where they stopped), before the count-in is planned.
  Only the listener's own Play does this: the restart a seek makes
  (`#start(false)`) goes where it was sent, so "from past the
  selection's end the song plays out" above now holds only for a seek
  made while it plays. Loop turned on with the playhead outside the
  selection already went to its start; both use the one rule.

**The drag's release goes to the stretch's start** (Kevin, later the
same day: with a stretch selected and Loop off, the Space bar played
from wherever the playhead had been left). The lane says when a
selecting drag ends (`onrangeend`, on the pointer's release or its
cancel; a plain click's release says nothing), and the stem rows and the
Comments row answer with `engine.goToSelection()`, a seek to `loop.start`
that keeps the selection. So a drag now does what a click on a section's
block does, select and go there, and:

- paused, Play or the Space bar starts at the stretch's start, with Loop
  on or off (off, the song plays on past the stretch's end);
- playing, playback goes to the stretch's start at the release, and with
  Loop on plays it round. This closes the gap left earlier in the day,
  when a stretch selected behind the playhead of a looping song let the
  song play out.

The start and not the end: the end would make Play skip what was just
selected. The move is made at the release and not at each move of the
drag, which would restart playback at every one. `goToSelection` is
optional on the Comments row's `TimelineSource`: a mix's player and a
session recording's have none and stay where they are.

**A seek made while the song loads is kept** (v0.297.1, the same day:
Kevin still got the song from its beginning on production). The rows are
up from the manifest as soon as the load starts, with their waveforms, so
they take a drag or a click long before a big song is in. `setLoop` had
no guard and drew the band; `seek` returned unless the status was
`ready`, so the playhead stayed at 0 and Play started there once the
song was in. `seek` now keeps the spot while the status is `loading`
(`#offset` and `position`, and `deselect` as ever), a buffered load
starts from it, and a streamed load sends the worker and the worklet to
it at `ready` in place of 0. With nothing loaded and nothing loading a
seek still does nothing, and a new load still starts from 0 (`#reset`).

So the rule Kevin stated holds through the one invariant, the playhead:
selecting a stretch puts the playhead at its start; Play starts at the
playhead; Loop on, the stretch plays round, and Loop off the song plays
on past the stretch's end. A playhead the listener then moves on purpose
with Loop off (the Home key, the arrows, a typed position) is where Play
starts.

### The count-in (2026-10-17)

With the click on, Play counts in before the stems start (Kevin: a
configurable length, a bar by default). The engine takes a `prelude`
(set by `StemClick`): called in `play()` with the context and the moment
the stems would start, it schedules the count-in's clicks, says how many
seconds to hold the stems, and can cancel itself; `play()` starts the
pass that much later (streamed: the worklet's "play" waits on a timer),
and `pause` or a seek cancels it. The beats come from `countInBeats` in
`measures.ts`: the grid's own beats leading up to the song's entry (the
first beat line at or after the playhead; bar 1 itself from before it),
so the count-in's "one" is the song's and the stems enter on it. Only
the beats before the playhead sound from the prelude; from the playhead
on, the click's regular plan has every beat, the entry's "one" included,
which is why the engine says where streamed playback will start
(`#streamStartAt`, read by `clockAt` until the worklet's counter
confirms it) and why the plan starts from the playhead rather than the
clock while the stems hold. The Transport's readout counts the count-in
down, "−1 | 4 … −1 | 1" (the bar before the entry's, the beats left in
it; `countInBeats` says how many beats are left at each). `click.countIn`
is 0, 1, 2 or 4 bars, remembered per browser (`stemshovel.clickCountIn`),
chosen in the Transport beside the click's level; `click.countingIn`
pulses the button while it runs. A re-plan of the click now adopts a
small shift of the clock's origin (a streamed report's jitter) without
dropping the clicks already queued; only a seek or a loop's turn plans
again.

## Kept on this device (2026-10-30)

Kevin asked whether Dawn's disk copies (docs/multitrack-recorder.md "A
disk copy of each source") could serve the Stem Player, the looper and
the Idea Recorder. The answer built here is the player's half, and only
the cheap half: the compressed renditions, not decoded PCM. Both of the
player's modes start from the stem's AAC `.m4a` (buffered fetches and
decodes it whole; streamed reads it by byte range), and until now only
the browser's HTTP cache kept those bytes, opportunistically and poorly
for Range reads. A kept song's renditions live in the Origin Private
File System under `stem-shovel/media/` (beside Dawn's `pcm/`), so the
audio, which is nearly the whole download, never fetches again on that
device and the song plays through a weak connection once the page has
loaded. The page itself still needs the network: a service worker for
the song page's shell is the step that would make the player work with
no connection at all, and it is not built.

- **Opt-in per song, a cache all the same.** The status line under the
  rows (`StemPlayer.svelte`, with a `songId`) offers "keep on this
  device"; kept, it shows the size with "remove", and "update" when a
  replaced stem's rendition is missing. Nothing is kept unasked. The
  copy is a cache: Safari purges script-writable storage after seven
  days without a visit, a private tab has no OPFS, and the budget
  (`STEM_MEDIA_CACHE_BYTES`, 1 GB, or half the site's quota) evicts
  whole songs least recently used first, so a kept song can be gone
  next time and simply downloads again.
- **The worker.** `workers/mediaCache.worker.ts` is pcmCache.worker.ts
  for opaque bytes: sync access handles (Safari has no
  `createWritable`), `index.json` with each file's size, last use and
  song, `.part` writes moved over when whole, the slice queue, every
  failure a miss. The key is the rendition's basename without its
  extension (`utils/mediaCacheKey.ts`): unique per rendition and stable
  across presigning, since a private song's URL changes its query every
  twelve hours. `audio/mediaCache.ts` is the page side and never throws.
- **The engine.** Only a kept song touches the cache on load: the
  player asks `keptOnDevice` (one second at most) before the first load
  and sets `engine.keepSong`; buffered mode then reads each rendition
  from the cache before fetching it and writes a miss's bytes (a copy:
  the decoder detaches the buffer it is given, and so does the write's
  transfer). An unkept song never starts the worker. Streamed mode
  always hands each stem's key to `streamWorker.ts`, which reads the
  cache's `index.json` once per load and opens a listed file whose size
  matches as a `File` through mediabunny's `BlobSource` (no sync handle,
  so no lock against the cache worker); anything wrong falls through to
  `UrlSource`, and the stream path never writes. `keptOnDevice` (bytes,
  complete, how many stems are missing), `keepOnDevice` (fetches only
  the missing renditions, then prunes the song's stale ones; throws when
  the budget will not hold the song) and `forgetDevice` are the
  component's three calls; `audio/deviceKeep.svelte.ts` holds the
  player's kept state and handlers and `KeepOnDevice.svelte` is the
  control (both kept out of the player, whose template Fallow already
  scores at its ceiling). The song page hides the player's status box
  and draws its own line in the player header, so it renders the
  control there itself through the player's exported `keepProps()`;
  the first release left it only in the hidden box.
  Eviction (`utils/mediaCacheEvictions.ts`, pure) removes whole songs,
  least recently used first, never the song being written unless it
  alone is over the budget (`utils/cacheBudget.ts`, shared with the PCM
  cache). Verified against real OPFS in Chromium on the dev server
  (write, stat, read, songs, prune, forget, the index on disk, clear);
  Vitest covers the pure parts and the protocol with a stubbed worker.
- **Not done, on purpose.** Decoded PCM copies and the stream voice for
  buffered mode (instant seek, less decode CPU) wait on a measurement
  that phones need them; the looper's loop already lives in IndexedDB at
  a size where OPFS gains nothing; the Idea Recorder's takes join only
  as part of this same cache if wanted. The looper and the Idea Recorder
  are unchanged.

## Tempo, key and time signature from the transport (2026-11-30)

Kevin: update the bpm from the stem player's transport, then the same for
the time signature and the key. For who may edit the song, each of the
transport's three readouts (the key, the tempo and the time signature in
force at the playhead) is a button (`TransportChangeMenu`, a
`ContextMenu` with one custom item) that opens that kind's changes as
rows to edit, remove and add to, the same rows the settings' Tempo & key
tab has: `SongChangeRows`, lifted out of that tab, shows every change
there and one `kind` here, without the choice of kind. A readout the
song has no value for reads "Set key" (or tempo, or time signature). A
listener, a share link and the demos keep the readouts as text
(`Transport`'s `editor` is null; the song page passes its `SongChanges`
through `StemPlayer`'s `changeEditor` only when `data.canEdit`).

The rows are the page's one `SongChanges`, so Save writes the song's
changes whole, the other kinds as they stand, and on an alternate
arrangement they are that arrangement's own. Opening an overlay starts
from the song's rows (`reset`); `save` answers whether it saved, so the
overlay closes on a save and stays open with the reason otherwise. Add
puts a change at the playhead (`add(kind, at)`), except the first of a
kind, which starts the song wherever the playhead is: a song's tempo is
the tempo at 0:00. Not done: opening the same overlay from the
timeline's tempo, key and time signature lanes.

## Zoom (2026-11-30)

Kevin: zoom in on the stem rows' waveforms, with the same logic as Dawn
and its code where it can serve. The rows' time axis is one object,
`TimeView` (`audio/timeView.svelte.ts`), made by `StemPlayer`: a zoom in
pixels per second as Dawn's is, or fit (null, the whole song, which is
the default and what every lane showed before), the first second in
view, and the lanes' width. Its `window` (`{start, end}` seconds, or null
at fit) is handed to every lane on the axis: `StemRow` (its `Waveform`
or `MidiRoll`), `SectionTimeline` (the sections strip and the tempo, key
and time signature lanes) and, through the `afterRows` snippet's
argument, the song page's and the demo's `CommentTimeline`. Each lane
maps a second to its own width over the same window, so a second is the
same x in every lane at every zoom. Nothing scrolls natively: the rows
keep their grid (the toolbar column beside the waveforms from `@4xl`,
above them on a phone), and the view moves by `start`. A shared
scrolling container would have meant rebuilding every row on Dawn's
sticky-header layout.

- **Controls.** `PlayerZoom` (out, in, fit the whole song) sits in the
  line that already holds the Tracks / Stage switch, so a phone's row
  gets nothing new; a step is Dawn's ×1.5, up to Dawn's 400 px a second,
  and fit is the least (`stepZoom`, `constants/timelineZoom.ts`). A step
  keeps the playhead where it is when it is in view, else the view's
  middle. ⌘/Ctrl-wheel over the lanes zooms ×1.15 a notch around the
  pointer (`zoomAnchor`, as Dawn); zoomed, a sideways swipe or a
  Shift-wheel pans (`timelineWheel`); a plain wheel still scrolls the
  page, and ⌘-wheel beside the lanes is still the browser's page zoom.
  `TimeScrollbar`, a strip over the waveforms' column that shows only
  when zoomed, is the whole song with a thumb as wide as the view and a
  mark at the playhead: drag the thumb, press beside it to center the
  view there, or use the arrow, Page, Home and End keys. Its cell is
  where the player measures the lanes' width. The zoom is remembered per
  browser (`stemshovel.player.zoom`, pixels per second or `fit`), read
  after hydration so the server's fit matches the first render. A
  remembered zoom that would show a short song whole is fit there. The
  Stage has no time axis: its comments row shows the whole song.
- **Under a finger** (2026-12-01, after a check in an emulated phone).
  The zoom buttons and the Tracks / Stage switch are 36 px tall (the
  zoom buttons 44 by 36, from 26 by 19) and the strip 24 px (from 12)
  when the pointer is coarse: `media-touch:`, a media entry in
  `uno.config.ts`. Zoomed, a finger's sideways drag over a waveform
  pans the view with the waveform under the finger (`laneSwipe`, an
  attachment on the rows in `StemPlayer`, for any lane marked
  `data-lane`), as a trackpad's swipe does; a tap still seeks,
  and at fit the drag still selects a stretch. Up or down scrolls the
  page: every `Waveform` says `touch-action: pan-y`. Before it, the
  browser took a sideways drag back after a move or two, so a finger's
  selection at fit was a sliver of what was dragged. A finger selects
  a stretch at fit only: zoomed, the drag is the pan.
- **Mapping.** Every handler still speaks in fractions (or seconds) of the
  whole song: `Waveform` and `MidiRoll` take a `view` (fractions of the
  song) and map a pointer's x through it (`viewToSong`) before seek, the
  loop drag, the ⌘-click / right-click menu or the keys see it, and draw
  the playhead and the loop band through `songToView`; outside the view
  they fall past 0..100 % and the lane clips them. The section blocks,
  the change markers and the bar 1 / end lines do the same in seconds,
  and the comments row draws only the comments in view (its card hangs
  below the row, so the row cannot clip).
- **Following.** While the playhead moves (playing, or a seek), the view
  turns the page as Dawn's does (`followScroll`: within 40 px of the
  right edge, the playhead lands 80 px in). A pan by hand holds the
  following off for 1.2 s and leaves it off until the playhead is back
  in view (`followPlayhead`), so a listener looking elsewhere is not
  dragged back; a wheel zoom at the pointer holds it too.
- **Detail.** Zoomed, a row draws only the stretch in view, a column per
  device pixel (`waveWindowColumns`): from the decoded audio when the
  player holds it (buffered: `engine.bufferOf`), each column's lowest to
  highest sample, at most 64 samples read a column (`columnPeak`, Dawn's
  loop lifted out); streamed, there is no buffer, so the row draws from
  the rendition's detail peaks (below) once they are fetched, and from
  the stored 1,024 peaks (`peakAt`) until then and for a stem that has
  none. No audio is fetched to draw. The comments row's mix waveform has
  detail peaks of its own (below). At fit the rows draw exactly as before.

### Detail for a streamed stem (2026-12-01)

Kevin: sharper zoom for streamed stems. The 1,024 stored peaks cover a
four-minute stem a quarter of a second each, so a streamed row went
blocky one step past fit. Decoding the stretch in view in the browser
was turned down: every pan would fetch and decode for every row, on the
devices that stream because they are short of memory, beside the decoder
that is playing. More peaks in the row was turned down too: the peaks
ride in every song page.

- **The file** (`constants/stemWave.ts`). A lowest and a highest value
  every 256 samples of the rendition at 48 kHz (187.5 a second, so a
  transient lands within 5 ms), as signed bytes behind a 16-byte header:
  about 90 KB for four minutes. It sits beside the rendition in Blob
  under the rendition's stamped name with `.wave` for its extension
  (`stemWavePathname`), in the same store, so each render's file has its
  own address and the 30-day cache header is safe.
- **Made in the jobs function, from the rendition** (`putStemWave` in
  `transcode.ts`): ffmpeg decodes what the player plays to PCM on its
  stdout, both channels, folded as it streams (`createStemWave`), the
  extremes across the channels so a hard-panned stem shows at its
  height. The render job makes it with the rendition; a failure there
  leaves a good rendition without it. For renditions made earlier, the
  song's visit schedules `stem-wave` for the stems `stemsWantingWave`
  names, `claimStemWave` the lock (`stem.wave_started_at`), and the file
  is recorded on every row that plays that rendition (`finishStemWave`:
  an arrangement's copy shares it). Nothing is backfilled until a song
  is opened.
- **It goes where the rendition goes.** `stem.wave_url` is one of a
  row's files (`STEM_FILES` in data.ts): counted by `unsharedStemBlobs`,
  deleted with the stem, the arrangement, the song, the project and the
  account, cleared and deleted with a new source (`NO_PLAYBACK`) or a
  new render, copied into an arrangement with the rendition, and moved
  between the public and the private store with the song (`relocate.ts`).
- **In the browser** (`audio/stemWaves.svelte.ts`). The manifest carries
  the file's address (`waveUrl`, presigned for a private song). A row
  asks for it only when zoomed, streamed and without decoded audio
  (`StemRow`), so a song played at fit or decoded in memory never
  fetches one. The cache fetches each file once, holds the newest 96,
  keys them without the signature, and tries a failed fetch again after
  30 s; the row redraws when its file lands. `waveWindowColumns` reads
  it between the decoded audio and the stored peaks: each column is the
  extremes of the bins it covers (`waveBinsPeak`).
- **What it is not.** At the top zoom (400 px a second) on a
  double-density screen a bin is about four device pixels, so the row
  shows the envelope and every hit in its place, not the single cycles
  the decoded audio shows. Measured against the decoded audio on dev at
  81 and at 400 px a second: the columns' heights correlate at 0.9 with
  no shift.
- **The Comments row's mix** (2026-12-01, `audio/mixWave.ts`). Zoomed
  in, the row draws from detail peaks of the mix in the same shape, so
  `Waveform` and `waveWindowColumns` treat it as a stem's. A buffered
  player makes its own from the audio it decoded, in the pass that
  already made the row's 1,024 peaks (`computeMix` in `audio/peaks.ts`):
  the sum's lowest and highest sample every 256 frames, the loudest
  sample at full scale. A streamed player has no audio to sum, so the
  row combines its stems' files once every one is held
  (`combineStemWaves`): each bin's lows summed and its highs summed,
  stopped at full scale, the rule the row's peaks follow at fit
  (`sumPeaks`), so it overstates where stems cancel and stands taller
  than the buffered row. The zoomed stem rows ask the same cache for the
  same files, so the row fetches nothing of its own; a song with a stem
  that has no file yet keeps the row on its peaks.
- **Not Dawn.** A Dawn clip draws from its source's 1,024 peaks only
  until the source has downloaded and decoded, then from the audio. A
  detail file there would need a column, a job and the Blob lifecycle
  above for the seconds a load takes, so there is none.

Shared with Dawn (StudioTimeline and the page), with Dawn's behavior
unchanged: `stepZoom` for its buttons and wheel, `zoomAnchor` for the
wheel's anchor, `followScroll` for its follow, `columnPeak` and `peakAt`
inside `clipWave`, and the numbers in `constants/timelineZoom.ts`. Not
shared: `clipWave` itself (it walks a clip's loops and warps through its
own scroller, which the player's rows do not have) and Dawn's scrolling
container.

## A stem's details (2026-12-01)

Kevin: optional details on each stem, from the row's menu: what
instrument it is, who played it, and notes. Three columns on `stem`
(migration 0127): `instrument`, `player` and `notes`, text, empty when
not given.

- **Where they are edited** (Kevin's choice of three layouts). The
  menu's first section holds Name, Instrument and Player as fields that
  save as each is left (a change, or Enter): `StemActions.renameTo` and
  `setDetail`, one remote command a field (`renameStem`,
  `setStemDetail`). This replaces the Rename item and its browser
  prompt; a name left empty goes back to what it was. Notes run longer
  than a menu holds, so **Notes…** opens a panel of their own: a text
  area with Save and Cancel (`setStemNotes`, up to 4,000 characters).
- **The notes' panel is its own popover, opened by script.** Opened by
  a `popovertarget` button inside the menu it is the menu's child in
  the browser's popover stack, and `ContextMenu` closes itself when
  focus leaves it, which took the panel down the moment its text area
  was clicked. `openNotes` closes the menu and then shows the panel. It
  is `popover="manual"`, so a click elsewhere does not throw away what
  was typed; Save, Cancel and Escape close it.
- **Who reads what** (Kevin's choice). The instrument and the player
  show beside the stem's name on the row (`stemDetailsLine`) and in the
  menu to anyone who may open the song, as the name does. The notes are
  the band's: `songView` blanks them unless its caller says the viewer
  is a member (`stemNotes`), which the song page does for whoever may
  edit the song or write in its chat; the home page's demo and share
  links never get them. A member who may not edit reads the notes with
  nothing to save.
- Not done: the details in the stems zip's names, the documentation PDF
  or a Dawn import; suggestions for the instrument and the player from
  the account's artists.

## The floating transport, and rows dragged into order (2026-12-06)

On the song page the transport stays at the top of the window, from the
md breakpoint up, while the rows under it scroll past, and leaves with
the player (Kevin: on a song with many stems Play was a long scroll
away; the actions row has stayed at the foot of the window the same way
since 2026-11-30). It is `position: sticky` on the transport's box
(`floatTransport` on `StemPlayer`, which the song page alone sets),
opaque then, since rows pass under it. Sticky needs the window to be the
nearest scroller, and a docked `FloatingPanel` put two in the way that
never scroll: its body's `overflow: auto` and its root's `overflow:
hidden`. With `scrollsWithPage` a docked panel's body is no scroll
container and its root clips with `overflow: clip`, which keeps the
rounded corners without making one (FINDINGS.md). Popped out, the
panel's body scrolls and the transport sticks to the top of the panel
instead. A phone's transport is 176 px tall, too much of the screen to
hold, and is left in the flow; below md the song page brings up a
compact one in its place (`MiniTransport.svelte`, 2026-12-09): Go to
beginning, Play, Loop and the position in one 58 px line fixed to the
top of the screen, shown once the full transport has left by the top of
the window (`utils/scrolledPast.ts`, an IntersectionObserver attachment)
and while any of the stem rows shows (`visibleShare`), so it leaves with
the player as the floating one does. It is rendered only then, so there
is one Play button to a screen reader the rest of the time. The tempo,
key and time signature, the click and the master stay on the full
transport, which also keeps the keys (Space, Home, L).

The rows are put in order by a grip: a drag (pointer events, so a
finger works) or the arrow keys, saved once the move is done
(`reorderStems`). The drag follows the pointer from the window
(`utils/followPointer.ts`), not from the grip: the list moves the
dragged row's own element when it goes down, and a browser takes the
pointer's capture from an element that leaves the page. `dropIndexAt`
puts the row where the pointer is, leaving the dragged row's own box out
of the count. `tests/e2e/player.spec.ts` drags a row down and back, and
scrolls the rows under the transport.
