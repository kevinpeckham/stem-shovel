# Chord Player: the piano's sounds on a circle of fifths

> **Palette** is the product name since 2026-10-16 (the route stays
> `/chord-player`, the Instruments menu says Chord Player), and the "Chord
> Palette" dropdown on the device is **Color** since the same day, so the two
> do not collide. The code keeps `chord-player` and `ChordPaletteMenu`.

Scoped 2026-10-03 at Kevin's request: a new instrument that plays every
sound the piano plays, with the piano's effects, through the Circle of
Fifths interface of his earlier project
(https://github.com/kevinpeckham/chord-player, live at fifths.app). Rolled
out in phases; by the end it is an input source for the looper and the
Idea Recorder, in the nav and footer, with its own user doc and page copy,
a demo on the home page, in the sitemap and indexable, usable signed out.

## What the chord player is

A circle of twelve positions, each a wedge for the **major** chord (outer
ring) and its relative **minor** (inner ring), with the key signature
beside it; a **diminished** chord per position exists in the data. Press
and hold a wedge and the chord sounds for as long as it is held; a second
finger on a sounding wedge, Shift, or a **7** pad adds the seventh
(dominant or major seventh for a major chord, a setting; minor seventh for
a minor chord). **Notes mode** turns the wedges into single chromatic
notes. The **key center** rotates the circle so any key sits at twelve
o'clock (or six). **Voicings**: standard, spread, rich, bass and root bass
(the enhancer in `chordEnhancer.ts` derives them from the triad). A
**progression pad** jots every chord played with its held length
quantized to beats at the current tempo (and rests from the gaps), wraps
by measures per the time signature, plays the progression back on a
lookahead scheduler with an optional click, and exports it as MIDI. The
original synthesizes its sound with oscillators (sine, triangle, square,
sawtooth) and a reverb; everything here is what Stem Shovel replaces with
the piano's engine.

## What already exists here

- **Text-to-Progression** (2026-10-04, Kevin: as the drum machine's
  Text-to-Beat; in barmark since 2026-11-02): `src/lib/server/textToChords.ts`
  goes through the same gateway call (`askForJson` in effect/ai.ts; the
  same model as textToBeat.ts, reasoning off) with a prompt that asks for
  a barmark chord chart in the player's key and the pad's meter (`key:`,
  `time:`, `tempo:`, `feel: swing` for a swung feel, with an amount
  (`swing 58%`, 50% to 75%) when the words call for one, one `## Section`,
  bars of chords by name with `/` holds and `N.C.`, 4 to 32 bars, no `%`
  or `x2`), the styles on offer with their hints, and the `setup`
  (`TextToChordsSetupSchema`: sound, mode, voicing, strum with direction,
  pattern and speed, the arpeggiator block, octave, sustain, effects as
  percentages). The reply (`TextToChordsReplySchema`) is `{ name, note,
  style?, setup?, chart }`; `parseTextToChordsReply` (tested) checks the
  JSON, runs `parseChart` and throws the error diagnostics ("line N: …")
  so the model gets another go, then returns the canonical print. The
  pad takes the answer through `importChart` (the same path as a pasted
  chart, below) with the setup applied first so its voicing and octave
  voice the chords, learn mode then switched off; the key, tempo and feel
  travel in the chart. Calls are logged (kind "text-to-chords"), 20 an
  hour per user or address (`textToChords.remote.ts`). The Describe menu
  sits beside Demos on the pad when the page's load says `aiAvailable()`.
- **The arpeggiator is a class** (2026-10-04, for the piano, docs/piano.md
  "Arpeggiator"): `audio/arpeggiator.svelte.ts`, the chord player's code
  lifted out whole; `chordPlayer.arpeggiator` is its instance (mode
  "replace", the chord as its tag, so `latchedChord` is the arpeggiator's
  latched chord or the strum pattern's), and the `arp*` fields and
  setters on the chord player are thin delegations, so the device,
  presets, demos and share links are unchanged. The Arpeggiator menu is
  `ArpeggiatorMenu.svelte`, shared with the piano.
- **Bebop and Cool styles, jazz demos** (2026-10-04, Kevin, from
  jazzguitar.be's chord progressions): the Jazz style split into its halves
  in `styledChord`: Bebop (6 on I with 6/9 under the pad, maj7 on IV, 7♭9
  on V and every other major with the 13 under, m7/m9 minors, vii m7♭5
  with °7 under) and Cool (6/9 on I and IV with maj9 under, unaltered 9
  on V and the dominants with 13 under, m9/m11 minors, vii m7♭5), tested.
  Seven demos in `constants/demoProgressions.ts`: the I–vi–ii–V and
  iii–vi–ii–V turnarounds, the minor ii–V–i (m7♭5 on VII's minor, the V
  as III's major), a jazz blues in F (Blues style, VI7 and the ii–V in
  bar 9), rhythm changes' A section, the backdoor ii–V (iv, ♭VII) and
  descending ii–Vs. Coltrane changes are left out: a demo is written by
  degree and a style gives each degree one quality, while a three-key
  cycle needs maj7 and 7 on the same degree.
- **The click under playback is the metronome button** (2026-10-04, Kevin:
  the pad clicked with the metronome off): `progressionPad.play` takes
  `click` from `metronome.running` (the claim then silences the metronome,
  the pad clicking on the chords' clock instead) and remembers it; while
  the pad plays, the device's metronome button shows and toggles
  `progressionPad.click`; `stop({ resume: true })` (the progression's end,
  Play pressed again) starts the metronome again if its click was on, so
  the button stays as it was; Stop, Escape and another transport's claim
  stop without resuming. The Timing menu's own click checkbox is gone. A
  single click on the Arp or Strum button switches it off latch and all,
  and the padlock shows only while on (Kevin: it stayed).
- **Strum mode and Stop** (2026-10-04, Kevin): the separate auto-strum is
  gone; the strum itself is the mode. With `strum !== "off"` a press goes
  through `#autoHold`, whose first slot is the press's strum, so a tap
  strums once and a hold runs `strumPattern` (`constants/autoStrum.ts`,
  now with "once", the plain strum, whose scheduler stops after slot 0);
  `strumDirection` turns the pattern's strokes over (up) or alternates
  each time through; `strumLatch` (the Strum button's double click, a
  padlock icon) keeps a pattern after release, as the arpeggiator's latch
  does; `setStrum("off")` ends a running pattern, held chords ringing on.
  Presets keep the `autoStrum` key (pattern, speed, latch, swing; an old
  `on` is ignored) and demo setups say `strumPattern`/`strumSpeed`. Stop:
  `chordPlayer.autoPlaying` (a latched chord) or the pad playing lights a
  Stop segment on the Play group beside Chords and Notes (the corner
  placement looked awkward, Kevin; on a phone a round one beside the 7
  pad while needed), disabled otherwise; it and Escape run `stopAll` (sustain lock and pedal off, every
  chord and pattern off, the pad stopped).
- **Share links** (2026-10-04, Kevin: as the drum machine's): the Share
  button beside UI (a Share section in the phone's wrench menu) copies
  `/chord-player#<payload>` and puts it in the address bar; the payload is
  `ChordShareSchema` (val/ChordShareSchema.ts: the piano preset data, the
  chord preset settings, the circle's look and key as `chordPlayer.uiSettings`,
  the session tempo) as JSON with every default dropped, base64url
  (`utils/encodeChordShare.ts`, `decodeChordShare.ts`, tested); decoding
  parses it through the schema, which puts the defaults back and refuses
  anything else. The page's `onMount` reads the hash and applies it over
  what the browser remembered (`chordPiano.applyPreset`,
  `chordPlayer.applyPresetSettings`, `applyUiSettings`, `metronome.setBpm`),
  with a notification; a hash that is not a link says so. Progressions and
  presets are not in a link.
- **Its own engine** (2026-10-04, Kevin: the home page's piano demo changed
  the chord demo's sound): `chordPiano`, a second `PianoEngine` with its own
  preferences key (`stemshovel.chord-piano`), is what the chord player, the
  pad, the device and its Effects menu (`<PianoEffectsMenu engine>`) drive;
  the looper hosts and taps it separately (a piano layer and a chords layer
  are separate sounds), the recorder captures it under `chords` and no
  longer makes piano and chords exclusive in a take. Samples are cached per
  module, so the second instance decodes nothing twice. An idea's `chords`
  still hold the chord settings only; the chord player's sound is not yet
  saved with a take.
- **The piano engine** (`src/lib/audio/piano.svelte.ts`, docs/piano.md):
  `noteOn(midi, velocity)` / `noteOff(midi)`, six sounds (Grand Piano in
  three sample tiers, Electric Piano, Organ, Synth Lead, Pad, Pluck), the
  effects (reverb, delay, chorus, tremolo, fuzz, wah, phaser, tone,
  rotary), presets (`currentPreset`, `applyPreset`, the site's five and an
  account's library), `hostContext(ctx)`, `output()`, `captureStream()`,
  MIDI in, `warm()`, `allOff()`, the power switch. The chord player plays
  **through this engine**: a chord is a set of MIDI notes it holds down
  and lets go. One instance, as the piano's own, so a chord on the circle
  and a note on the keys share the sound, the effects and the preset; the
  piano's `Piano.svelte` menus (Sound, Effects, Presets, Volume) are the
  chord player's menus too, lifted into a shared `PianoSoundMenus` piece
  where the markup is the same.
- **The device idiom**: `device-chrome`, `device-screen`, button groups,
  `ContextMenu` menus, `SourceButton`, container queries (docs/looper.md).
- **Page copy** (docs/page-copy.md), **user docs** (`scripts/user-docs`),
  the **Instruments** nav menu and the footer row, `isIndexablePath`,
  the sitemap, the home page demos (`PianoDemo`, `SongPlayerDemo`), the
  looper's and recorder's source rows (`LoopSource`, `RecorderSource`).
- **The metronome engine** and **tap tempo** (shared with the looper and
  the drum machine); the looper's and recorder's transports.

## The design

### Sound

Chords are MIDI note sets, built from the circle's data by a pure util
(`src/lib/utils/chordNotes.ts`, tested): root pitch class + quality →
intervals (major 0 4 7, minor 0 3 7, diminished 0 3 6; sevenths +10 or
+11) → the voicing's octave placement (standard: root position around C4;
spread: the fifth up an octave; rich: a doubled root above; bass: the root
an octave below; root bass: a lone bass root plus the triad). Played with
`piano.noteOn` at a velocity from the setting (and later from how fast the
wedge was pressed, if pointer pressure is ever worth it) and released with
`piano.noteOff` on pointer up, so the piano's envelopes and sustain apply.
A **strum** setting (off, slow, medium, fast) staggers the note-ons by a
few milliseconds each, low to high, which the oscillator original could
not do and which makes the sampled Grand Piano sound played rather than
pasted. **Notes mode** plays one note.

### The circle

`CircleOfFifths.svelte`: an SVG with two rings of twelve wedges (major
outside, minor inside) and the key signatures, built from
`circleGeometry.ts` (ported: `wedgePath`, `textCoords`) and
`circle-of-fifths-data.json` (ported, with MIDI pitch classes added), the
key center rotating the whole thing. Pointer events on the wedges
(`pointerdown`/`up`/`cancel` with capture, several pointers at once), the
second-finger seventh, keyboard play (the number row and letters mapped to
the twelve positions, Shift for the seventh, as the piano maps keys) and
MIDI in through the piano's existing connection. The device's screen shows
the chord names sounding (the center display of the original), the key
and the preset, with "edited" as the piano's does.

### Settings (the menus on the device)

- **Sound**, **Effects**, **Presets**, **Volume**: the piano's, shared.
- **Chords** menu: voicing, seventh type (dominant / major 7), strum,
  velocity, octave for notes mode, chords/notes mode.
- **Circle** menu: key center, key at the top or the bottom, show key
  signatures, show Roman numerals for the key (I ii iii IV V vi vii°),
  highlight the key's diatonic chords (the six wedges that belong to the
  key center, the original's affordance for beginners).
- **Timing** menu (phase 2): tempo + tap, time signature, click, accent.

### The progression pad (phase 2)

The original's best idea for songwriters: a strip under the circle that
jots every chord as it is played, with its length in beats from how long it
was held (quantized at the tempo; gaps become rests), wrapped by measures.
Edit (delete last, clear, undo), play back on a lookahead scheduler with
the metronome's click, loop, and export as `.mid`. Kept per browser; a
signed-in user can save it with a name (a `progression` row, account-
scoped like a beat) and load it. The looper and the recorder get it for
free because the pad plays through the same engine.

### As an input source (phase 3)

The chord player is a sixth `LoopSource` and `RecorderSource`, "Chords",
beside the piano: it shares the piano engine, so capture is the piano's
`output()` / `captureStream()` and nothing new is tapped; what changes is
that the pages open the circle's panel for that source (a `FloatingPanel`
of its own, as the piano's) and settings saved with an idea or a loop
include the chord player's (`IdeaInstrumentsDataSchema.chords`). Toolbar
buttons on the looper and the recorder open the panel.

## What shipped: phase 1 (2026-10-03)

The instrument and its page, as scoped: `src/lib/constants/circleOfFifths.ts`
(the twelve positions with pitch classes, the key centers, the keyboard
map, voicings, seventh types, strums), `src/lib/utils/circleGeometry.ts`
and `chordNotes.ts` (tested), `src/lib/audio/chordPlayer.svelte.ts` (the
state and the play through `piano`; settings under
`stemshovel.chord-player.*`), `CircleOfFifths.svelte` (the SVG: pointer
capture per finger, `data-index`/`data-quality` on the wedges, the center
readout, the key mark) and `ChordPlayer.svelte` (the device: screen, Power,
Sound, Chords/Notes, Key, the 7 pad, the five preset buttons with a link to
the piano page to manage them, the Chords, Circle and Effects menus,
Volume). The piano's effects sliders moved into `PianoEffectsMenu.svelte`,
rendered by both devices. The page `/chord-player` loads what the piano
page loads; in the nav and footer, the sitemap, `isIndexablePath`, the
robots route, vercel.json's noindex exception, the smoke rows, the seeds
(`chord-player` user doc, `chord-player-page` copy) and the built-with
credits. Decisions taken from the open list: the number row and the row
below for the keyboard, no diminished ring, a progression's own table
when phase 2 comes. Verified on dev with Playwright: C major held is
60 64 67 on the piano, Shift adds the seventh, the key center turns the
keyboard's mapping with the circle, notes mode plays a single note, the
menus open, and the nav lists the instrument.

Kevin's first pass, the same day: a note the pedal holds **restrikes** on a
new press (`HeldNotes.on` returns true for a pedal-held note and the
engine's `#start` releases the old voice; the piano's keys too); a
**keyboard labels** toggle draws each wedge's key under its chord name
(`CHORD_KEY_LABELS`, `showKeys`); the device **badge** in dark text; a
**limiter** at the end of the piano's chain (`DynamicsCompressorNode`,
threshold −6 dB, ratio 20, 2 ms attack, in `pianoFx.ts` before the master,
so the looper's and recorder's taps carry it) and a chord's velocity
scaled by √(3 / notes) so a five-note voicing sums near a triad's level;
and the **phone layout**: one row of Power, Sound, a Key dropdown and a
wrench menu (the mode, keys, presets, volume and the three settings menus
as collapsible sections), captions gone, the 7 pad a round thumb button at
the device's lower left.

## What shipped: phase 2 (2026-10-03)

The Timing menu and the progression pad. `src/lib/audio/progression.svelte.ts`
is the pad: it listens to the chord engine's presses and releases
(`chordPlayer.listener`) and writes an entry per chord. Its beats are
onset to onset (`utils/chordRhythm.ts`, `jotLengths`): first the held
length when it lets go (under a beat and a half is one, under three two,
else four, at the metronome's tempo), revised when the next chord starts
to the time until then, so the time a mouse takes to reach the next wedge
is never a rest (Kevin's first pass found rests between quick chords). A
silence of two beats or more after the chord keeps the held length and
writes a rest of two or four beats; over eight beats is thinking time. A
chord pressed before the last lets go ends the last there. Jot is off by
default: it is a mode, not a loss. The entries are grouped by measure for the
screen (`measuresOf`; a straddling entry starts the next bar), kept under
`stemshovel.chord-player.progression`, and edited by picking one (beats 1,
2, 4; a rest in its place; remove), undo (fifty steps) and clear. Playback
runs on the piano's AudioContext with the lookahead scheduler: the chords
go through `chordPlayer.sound()` at their times (released a sixteenth
before the next, as in the MIDI) and a click of the pad's own is scheduled
sample-accurately on the same clock, so the two cannot drift; the pad
claims playback like every transport. The free-running metronome is the
click to jot against (the Timing menu's Click button), and its tempo, tap
and beats to the bar are the pad's. MIDI export is `utils/encodeChordMidi.ts`
on `utils/midiFile.ts`, the format-0 writer the drum machine's export now
shares. Saved progressions are the `progression` table (migration 0069;
`remote/progressions.remote.ts` mirrors the beats: an account's library,
every member reads, editors keep), loaded by the page with the piano
presets and handled in `ProgressionPad.svelte`'s Saved menu. The Circle
menu gained a dim on the chords outside the key, and the device a numerals
toggle (IV, beside the keyboard button) that writes every wedge's Roman
numeral relative to the key (`CircleOfFifths.svelte`: a table of twelve by
distance clockwise from the key's drawn index, per ring; the diatonic six
in accent). With the key labels up, a strip under the circle names the
other shortcuts (and the key labels are the piano's blue). The arch
layout (`chordPlayer.layout`, a View button): `circleGeometry.ts` now
describes a wedge as a slot (center, angles, scale), `CIRCLE_SLOTS` the
circle and `ARCH_SLOTS` the arch, a 480 × 320 box with wedges 9 to 3 on
a 230-radius half circle, the two end wedges cut at the horizontal (15°
each, labels at 0.8), and 8 and 7 (4 and 5) as leg slots: rectangles whose
first edge is the end wedge's level face, stacked 32 units each straight
down, the rings' depths kept and the labels at 0.6; no slot for 6. Kevin
got there in steps: fans in the top corners, then under the arch, then
rectangles aligned with the end faces, half as tall, then the ends cut
flat. `CircleOfFifths.svelte` draws whichever set it is given, fonts
scaled per slot (label offsets floored at three quarters, since the small
fonts stop at 7), signatures only on full-size wedges. `ARCH_DOWN_SLOTS`
is the arch mirrored top to bottom, drawn when the key is not at the top
(`chordPlayer.drawnLayout`; the arch never rotates the positions by six,
it turns itself over): a bowl with I at the bottom for a thumb on a phone
(Kevin). Defaults after Kevin's pass: the dim on, the signatures off, the
key at the bottom (the arch a bowl). The keyboard map is relative to the
key's drawn index (`keyIndex`), so 1 and Q are the key wherever it sits;
the signatures run along the rim, rotated with their wedge. **Presets** (Kevin, the same day): the chord player's five buttons are
its own on the shared library: `piano_preset.chord_slot` (migration
0072), the data layer's slot helpers and the save/set-slot/site remote
functions take an `instrument` ("piano" by default, so the piano's calls
are unchanged), `resolvePianoSlots` and the browser overrides too.
`ChordPresets.svelte` is the rack: the buttons, and a manage menu that
saves the sound playing onto a button, puts any library preset on one (a
select per button), renames, clears, with the site's defaults for a
system admin; the link to the piano page is gone. A sustain pad joins the
7 pad (held, the pedal; a double tap on it or on the space bar locks the
pedal down, `sustainLocked`, until the next double tap or Escape); from @xl both are round pads in the box's free corners (the arch's
top corners, the bowl's bottom ones), a hand each. The arch is the default
layout, and the wedges' names come from `chordPlayer.wedgeLabels` (the
style's chord per degree with the 7 pad folded in), long names shrinking
to fit. **The arpeggiator** (Kevin): in the engine (`arp*` state persisted under
`stemshovel.chord-player.arp-*`). With `arp` on, `press()` and the pad's
`sound()` put the chord's notes into `#arpHeld` instead of sounding them;
a lookahead loop on the piano's context (`startLookahead`) schedules one
note per step (the metronome's beat over `ARP_RATES.perBeat`), on at the
step and off after `arpGate` of it, through `#arpSequence()` (held chords'
notes ascending through `arpOctaves`, ordered by `arpPattern`). A new
chord re-anchors the grid (`#arpRestart`), so chord changes land on the
press; `release()` drops the chord and, with `arpLatch`, keeps the last one
running; `allOff` stops it. The home demo passes `pad={false}`. The Electric Bass is sampled
(`audio/bassSamples.ts`: FreePats' twelve notes E1 to D#2 as mp3 in
static/kits/bass from `scripts/bass-samples.ts`, the pitch class's sample
shifted by octaves, an octave under the key; the `synthVoice` bass patch
stands in until they decode). The arpeggiator is a split button at
desktop (Arp, and its settings on the caret) and a wrench section on a
phone; `ChordPresetSettings.arp` saves it with a preset. **The readout** (Kevin): the chord name at the hole's center on every
layout, and under it the sounding notes from `chordPlayer.soundingSpelled`
(`utils/noteSpelling.ts`: letter, accidental, octave and the treble-staff
step, flats for positions 0 and 6 to 11, sharps for 1 to 5), written as
names or drawn as a small staff in `CircleOfFifths.svelte` (five lines,
ledger lines, noteheads with accidentals), per `noteReadout` (which since
2026-12-11 can also ask for the chord as a guitar shape or on a piano
keyboard: "What shipped: the readout as a guitar chord" and "as a piano
chord"). A second
keyboard map, by degree (`DEGREE_KEY_CODES`, `chordPlayer.keyMap`,
the Circle menu): the number row is I to VII then the five chromatic roots
rising (♭II ♭III ♯IV ♭VI ♭VII), the row below the minors on the same
roots, so 1 4 5 is I–IV–V; Kevin asked for 1 to 7 and left the rest open,
and the chromatic five on 8 to = in rising order keeps every root on one
column with its minor beneath it.

**Styles** (Kevin, the same day; on the device a style is a **Chord Palette**, the
label of the dropdown, its caret menu, `ChordPaletteMenu.svelte`, and the
editor's buttons since 2026-10-06, the engine, schemas and share links keeping
`style`): `constants/chordStyles.ts` lists the
styles and the recipes (intervals above the root and a name suffix);
`utils/styledChord.ts` picks a recipe by style, degree (fifths from the
key; a minor's degree is its own root's, three fifths on from the wedge)
and quality, and the 7 pad's raised recipe, tested. `chordNotes.ts` gained
`voiceChord` (any intervals through the voicings: the triad moves as
before, the extensions stay above), with `chordMidi` on top of it. The
engine's `style` is persisted and saved in `ProgressionData.style`
(optional, no migration), applied when a progression opens; the Chords
menu's Style select sits above Voicing and the screen line names a style
other than plain. Custom styles (Kevin, the same day): `chord_style`
rows (migration 0071; `ChordStyleSchema.ts`: twelve degrees per ring,
each a plain and a held recipe id; `chordStyles.remote.ts` after the
progressions), loaded with the page into `chordPlayer.customStyles`; the
engine's `style` is a built-in id or `custom:<id>`, `recipe()` reads the
custom rings or falls back to `styledChord`, and `ProgressionData.style`
is a free string now. `ChordStyleEditor.svelte` is the editor in the
Chords menu (`builtinStyleData` writes a built-in out as a starting
point); a progression naming a style the account no longer has keeps
playing its notes and leaves the style alone. **Notes and panels** (Kevin, the same day): the page holds the device in
a `FloatingPanel` with a pop-out from lg, as the looper's page does, and
for a member a second panel with `ProgressionNotesPanel.svelte`, the
recorder's editor over the pad's `notes` (kept per browser with the pad,
saved with the row: `progression.notes`, migration 0070). The panel
autosaves through `saveProgressionNotes` when the pad is a saved row, and
a first note on an unsaved pad creates the row (`saveProgression` with the
pad's data, named from the pad or "Untitled progression"), so notes stand
alone; emptying the notes of a row without chords removes it
(`deleteProgressionIfEmpty`), as an idea goes. The page's `saved` list is
bound through `ChordPlayer` to the pad so both panels see one list. The
pad and the Timing menu show from the `@xl` container
breakpoint: a phone keeps to the circle (Kevin). The home page's demo,
when it comes, passes `pad={false}`.

## What shipped: phase 3 (2026-10-04)

"Chords" is a `LoopSource` and a `RecorderSource` beside the piano. The
looper taps `piano.output()` a second time under its own gain
(`#tapSource("chords", …)`), so arming either captures the one engine;
layer labels start "Chords", `hasSource` and the latency shift treat it as
the piano. The recorder's `instrumentStreams` returns the piano's capture
stream under `chords` too, and the page keeps the two mutually exclusive
in the take. Each page has a `ChordPlayer` in a `FloatingPanel` (`pad`
off, the site's chord presets, the account's presets and custom styles)
with a toolbar button, `spaceOwner` "chords" for the keyboard, and saves
`ChordPresetSettings` as `IdeaInstrumentsData.chords` (a take with chords
in it, a loop with a chords layer), applied when an idea loads.

## What shipped: learn mode, demos, inversions, strum (2026-10-04)

`constants/demoProgressions.ts` writes the demos by degree (fifths from
the key and a ring, beats, a seventh flag); `progressionPad.loadDemo`
turns one into entries in the current key through `chordPlayer.drawnIndexOf`
and `chordAt` (the chord-mode half of `press`, now a method the pad can
call), opens it on the pad and switches learn mode on. Learn mode lives
in the pad: `learnIndex` and `learnTarget` (rests skipped), the listener's
`down` advancing the cursor on the right wedge and jotting nothing while
learning; `CircleOfFifths` outlines the `target` wedge and the readout
says "Next: …" while nothing sounds. Inversions: `voiceChord` takes an
`inversion` (the lowest triad notes up an octave before the voicing lays
them out), `CircleOfFifths` turns a short vertical drag within the pressed
wedge (18 px a step, two steps) into `oninvert`, and `chordPlayer.invert`
re-presses the wedge at that inversion without a strum, the name gaining
the bass note after a slash. The strum has a direction (down, up,
alternate) and an accent (top or bottom note louder) in `#strike`.

## What shipped: the Download menu and the key (2026-11-02)

The pad's MIDI button became a **Download** menu (`ProgressionPad.svelte`):
MIDI file, as before (`utils/encodeChordMidi.ts`), and **Barmark chord
chart**, a `.chart.md` from `utils/progressionChart.ts`: `key:` from the
player's key center, `time: <beats>/4`, `tempo:`, the session swing as
`feel: swing N%` (where the off-beat lands, `utils/swingPercentOf.ts`:
50 + 50/3 × swing, one decimal; bare `feel: swing` at the triplet feel,
nothing when straight; stem-shovel issue 4, barmark 0.9.0), one
`## <name>` section, and the entries laid
on a beat timeline and cut at bar lines, one slot a beat (`/` holds,
`N.C.` for a rest), four bars a line, then barmark's `printChart` for the
canonical text. The first step of docs/barmark-integration-audit.md. A
progression's `data` now carries `key` (the circle index, optional, so
older rows still read): the chart can name its key and opening a saved
progression puts the player back in the key it was jotted in, so the
wedges it lights are the ones that were pressed.

## What shipped: humanize on the pad (2026-11-02)

The Timing menu's **Humanize** slider (`pad.humanize`, 0 to 1 in steps of
0.05, `stemshovel.chord-player.pad-humanize`, off by default: a setting
that changes what plays is a mode, not a default). In `#schedule` each
chord draws `utils/humanizeOffsets.ts` once, the Studio's amounts (±30 ms,
±20 percent of velocity at full, which `utils/swingNotes.ts` now shares),
and lands at `start + seconds`, never before the previous chord or the
present, released by the same shift, through `chordPlayer.sound(by, entry,
scale)`; the click stays on the grid, so the scatter is heard against it.
`encodeChordMidi` takes `{ humanize, random }` and moves each chord's
notes together by the same amounts in ticks and velocity, so the download
matches what was heard (the second step of docs/barmark-integration-audit.md).

## What shipped: import a chart (2026-11-02)

Item 4 of docs/barmark-integration-audit.md. **Import**, beside Demos on
the pad (`ProgressionImport.svelte`: a textarea, a file picker for
`.chart.md`/`.md`/`.txt`, "Put it on the pad", warnings and an error
line), hands the text to `progressionPad.importChart(text, { name?,
setup? })`, which throws the chart's errors or lands
`utils/chartToProgression.ts`'s reading: the bars (`parseChart(text).bars`,
replays expanded, `%` resolved) laid on one beat timeline
(`beatsOf(meter) / slots.length` a slot, a group splitting its slot, a
hold extending the span before it across bar lines, so a hold after
`N.C.` stays a rest), each span's end rounded to the beat without
drifting later chords, whole-beat lengths emitted as 4s, a 2 then a 1 (a
3-beat chord is struck again), `N.C.`, `--`, note sets and unreadable
slots as rests; a chord's `label` is the canonical symbol with ♯/♭ on
the root and bass, its `notes` `voiceChord` from the record's intervals
in the player's voicing and octave with a slash bass an octave below,
its `wedge` the circle id for the root and quality (b3+b5 diminished, b3
minor, else major). The first bar's tempo (else the pad's), meter
(clamped 2–6) and key (the tonic moved to its parent major, then the
circle index) go with the data through `open`; a written `feel:` sets
the metronome's swing from the bar's `swingPercent`
(`utils/swingOfPercent.ts`, the export's inverse: 0 for straight, 1 for
bare swing or shuffle, past 66.7% clamped to 1 with a warning, so a
chart's groove survives an export and re-import). Warnings come
back once each (rounding, re-striking, a change of meter, tempo or key
mid-chart, the 400-entry cap, barmark's own warnings) and the component
lists them. The export (`progressionChart`) round-trips through it. The
util is pure and tested; `tonicPitchClass` moved to its own util for it
and `chartKey.svelte.ts`.

## What shipped: the readout as a guitar chord (2026-12-11)

An approved request asked for guitar or piano chord shapes in the middle
of the circle in place of the staff. Kevin's scope: guitar chords, as a
setting, the notation staying the default.

- **The setting** is a fifth value of `noteReadout`, `"guitar"` ("As a
  guitar chord" in the UI menu's "Notes in the Readout"), beside
  `names`, `staff`, `both` (still the default) and `off`. It is
  remembered per browser like the others (`note-readout`) and rides in a
  share link (`ChordShareUiSchema`); a link from an older build has no
  such value and opens as before.
- **The shape** comes from `@barmark/fretboard` through
  `utils/guitarShape.ts`: the sounding chord's name as the readout shows
  it ("C♯m7", "B°", "C/E") is read by barmark's `parseChord` and
  `shapeFor` gives its first-choice fingering (the table of common
  shapes, or the finder for a chord outside it). So the diagram is the
  chord's, not the voicing's: Open, Close and Rich draw the same shape,
  and a chord turned over by a drag draws the shape with that bass
  (C/E is the C shape over the open low E).
- **Fetched on demand.** `chordPlayer.setNoteReadout("guitar")` (a
  choice, a restored setting or a share link) imports `guitarShape`
  dynamically, in the browser, so the table reaches only those who
  choose the readout. `chordPlayer.soundingShape` is null until it
  arrives, and if the fetch fails.
- **The drawing** is our own SVG inside `CircleOfFifths.svelte`, at the
  circle's scale, from `utils/chordDiagram.ts` (the picture's parts, no
  sizes: dots, the barre, open and muted strings, the first fret, four
  fret spaces or five): the low E at the left, the nut as a thick line or
  "4fr" beside the first row, a bar for a barre, a ring over an open
  string and a cross over one not played. The group is `role="img"` and
  named "C as a guitar chord: x32010". barmark's own `diagramSvg`
  (`@barmark/render`) was not used: it returns a whole SVG as a string
  styled by barmark's stylesheet, and the readout is drawn inside the
  circle's SVG in UnoCSS classes.
- **No shape, the notes written.** Two chords held at once, a chord no
  hand can hold and the moment before the finder arrives have no shape;
  the readout then writes the notes' names out, as the "Written" readout
  does, and never stands empty. (Single notes had none either until "A
  note on the guitar", below.)
- **Not built:** a choice among a chord's other shapes (`shapesFor` gives
  about ten), left-handed diagrams, other tunings, and fingering numbers.
  (The request's other half, piano shapes, followed the same day: the
  next section.)
- **Tests:** `guitarShape.test.ts`, `chordDiagram.test.ts`,
  `CircleOfFifths.svelte.test.ts`, the share codec's test, and a browser
  test in `tests/e2e/instruments.spec.ts` (the default unchanged, the
  diagram for C and F, the setting and its shapes back after a reload).

## What shipped: the readout as a piano chord (2026-12-11)

The other half of the same request, on Kevin's word after the guitar
readout shipped (v0.306.0).

- **The setting** is a sixth value of `noteReadout`, `"piano"` ("As a
  piano chord" in the UI menu), remembered and shared as the others are.
  The staff with the names is still the default.
- **The keys** come from `chordPlayer.soundingKeys`, in semitones up from
  a C. For the one chord sounding they are the chord's by its name
  (`utils/pianoShape.ts`, on barmark's `parseChord`): root position with
  each tone where the name puts it (a ninth a ninth up), the way the
  piano's chord finder lays a chord out; a chord turned over by a drag
  has its bass at the bottom and the other tones close above it (C/E is
  E G C); a bass that is not a chord tone goes under the chord. So, as
  with the guitar shape, the picture is the chord's and not the
  voicing's: Open, Close and Rich light the same keys, whatever the
  octave.
- **Never empty.** Two chords held at once have no one name, so the
  keyboard lights the sounding notes brought together
  (`utils/closeKeys.ts`: the lowest where it sits in its octave, every
  other note once in the octave above it). Single notes (notes mode) are
  lit where they sound, counted from the C at or under the lowest note
  the mode can play in the key, so a note a semitone up is one key to the
  right all along the row ("The notes rise along the row"). Unlike the
  guitar readout there is nothing to fetch: barmark's chord parser is
  already with the Palette.
- **The drawing** (`utils/pianoDiagram.ts`, drawn in
  `CircleOfFifths.svelte`) is one keyboard for everything: from C up two
  octaves and a third (C to E, seventeen white keys and twelve black),
  always the same, so a key keeps its place from note to note and chord to
  chord. The first build drew two octaves starting on C or on F by the
  chord's lowest key, to give high chords room; Kevin found the fault the
  same day in notes mode in F: E lit the third white key and F, the next
  note up, the first, as if it were lower. The extra third is what the F
  start was for: a chord up to an eleventh on any root fits, and a tone
  past the last key (a thirteenth on a high root) comes down an octave.
  Lit keys are the accent color. The group is `role="img"` and named "C
  on a piano keyboard: C E G", the keys named as the readout spells the
  sounding notes.
- **Why not from the key's own note** (Kevin's question): notes mode
  sounds every note within the octave set, C to B, so on any keyboard that
  does not start on C some pair of neighbors is drawn an octave apart
  the wrong way round, which is the fault above moved elsewhere; and a
  keyboard whose first key changes with the key is a different picture
  in every key, where a player finds a note on a piano by the black keys
  around C.
- **Not built:** the arpeggiator's current note on the keyboard (the staff
  lights it), fingering, and a wider keyboard for the real voicing.
- **Tests:** `pianoShape.test.ts`, `closeKeys.test.ts`,
  `pianoDiagram.test.ts`, `CircleOfFifths.svelte.test.ts`, the share
  codec's test, and a browser test in `tests/e2e/instruments.spec.ts` (a
  chord, a turned chord, a single note, the setting back after a reload).

## What shipped: the key in rising order (2026-12-11)

Kevin: "In the key selector, I want the keys to go sequentially." Until
then the Key buttons and the arrow keys turned the key a fifth at a time
and the two Key Center dropdowns listed the keys round the circle (C, G,
D, A…).

- **The dropdowns** (the UI menu's Key Center, and the device's own on a
  narrow screen) list C, D♭, D, E♭, E, F, G♭, G, A♭, A, B♭, B:
  `KEY_CENTER_OPTIONS` in `constants/circleOfFifths.ts`, which replaced
  `KEY_CENTERS`.
- **The Key buttons and the left and right arrow keys** step a semitone:
  `chordPlayer.stepKeyCenter(±1)` through `utils/keyCenterBySemitones.ts`
  (a semitone is seven fifths, octaves aside). The arrows follow the
  buttons, as Kevin's earlier rule had them.
- **What did not change:** `keyCenter` is still the key's place on the
  circle (0 = C, clockwise), so stored settings, presets, pad files and
  share links read as before, and the circle itself still turns by the
  key.

## What shipped: the notes' keys, left to right (2026-12-11)

Kevin: in single note mode the number keys should go "from top left to
top right sequentially across the number keys from one to hyphen", so
that in D on the default arch A is 1, D is 6 and G is hyphen. Until then
notes mode borrowed the chords' maps (by degree, or round the circle),
which put the notes on the row in no order a player could read.

- **The map** is `NOTE_KEYS` in `constants/circleOfFifths.ts`, one per
  layout, in the shape of the chords' maps (a key code to a distance
  clockwise from the key, and labels by that distance), so
  `chordPlayer.keyCodes` and `keyLabels` return it in notes mode and the
  component and the circle read it as they read the others.
- **On the arch** (either way up) the number row runs along the notes
  from the arch's left end to its right: 1 to hyphen are the eleven notes
  drawn, the key's own note in the middle on 6. The equals key is the
  twelfth note, the one the arch leaves out (the tritone), which the old
  map could also reach.
- **On the circle** the row goes clockwise from the key: 1 is the key's
  note, equals the note below it.
- **The row below** (Q to ]) plays the same notes an octave lower, key
  for key, since the same day ("Two octaves of notes").
- **The legend** under the circle says "1–- the notes, left to right" (or
  "1–= the notes, round from the key") in notes mode, where it described
  the chords' map.
- **The notes' octave** changed the same day: the next section.
- **Tests:** `constants/circleOfFifths.test.ts` (Kevin's example in D,
  the twelfth note, the circle, the labels) and a browser test in
  `tests/e2e/instruments.spec.ts`.

## What shipped: the notes rise along the row (2026-12-11)

Since phase 1 every note of notes mode sounded inside the octave set, C
to B (`noteMidi(pitch, octave)`), whatever the key. So somewhere along
the row the wedge after B played the C eleven semitones below it. Kevin
heard it on the bass ("the C is not one step up, it's down a whole
octave or more, even though the display says B3 and C3": the display was
right, C3 is under B3, and the order of the wedges was the lie), and the
same wrap is what made the piano readout's lit key jump.

- **The pitch** of a note is now the key's own note in the octave set
  plus `utils/noteOffsetFromKey.ts`, by the wedge's distance clockwise
  from the key. On the arch the notes rise from the arch's left end to
  its right, five semitones under the key's note up to five over it (in
  D with the octave at 4: A3 on 1, D4 on 6, G4 on hyphen), and the
  tritone the arch leaves out is the next one up. On the circle they rise
  clockwise from the key all the way round. The readout's name carries
  the octave the note sounds in (C4 after B3).
- **The octave setting** is therefore the octave of the key's own note,
  as it is of a chord's root. Turning the key from B to C still drops the
  row, as it drops the chords.
- **The piano readout** lights a single note where it sounds:
  `chordPlayer.soundingKeys` counts from the C at or under the lowest
  note the mode can play in the key, and `pianoDiagram` draws a key where
  it is told to be (it no longer brings the lowest key down to the first
  octave). The run of notes sits on the keyboard unbroken.
- **Saved progressions** keep their notes: the pad stores what sounded.
- **Tests:** `noteOffsetFromKey.test.ts`, `pianoDiagram.test.ts`, and a
  browser test in `tests/e2e/instruments.spec.ts` (the row in D is MIDI
  57 to 67 in order, and each lit key is to the right of the one before).

## What shipped: two octaves of notes (2026-12-11)

Kevin, on seeing the notes rise: split each note's wedge in two, as a
chord's is, for a higher and a lower octave, on the keys the two rings
have in chords.

- **Two wedges a note** in `CircleOfFifths.svelte`'s notes mode, on the
  chords' own rings: the outer plays the note as before (the key's own
  note in the octave set), the inner the same note an octave lower. They
  press as the chords' wedges do (`data-quality` major and minor), so
  `chordPlayer.press` reads the inner ring from the quality and lights it
  as `note:<index>:low`; the outer keeps `note:<index>`, so a saved
  progression's notes still find their wedge.
- **The keys** follow the rings as in chords: the number row is the
  outer, the row below (Q to ]) the inner (`NOTE_KEYS` keeps each row's
  quality), and each wedge carries its own key label. The upper row is
  the higher octave, as on the piano's own computer keys.
- **The piano readout** draws three octaves in notes mode
  (`pianoDiagram(keys, 3)`), counted from the C at or under the inner
  ring's lowest note, which holds both rings in any key; the inner ring's
  notes sit an octave to the left of the outer's. Chords keep the two
  octaves and a third.
- **My calls, Kevin's to change:** which ring is the lower (the inner),
  which octave is the one set (the outer's), and plain note names on both
  rings (no octave numbers on the wedges; the readout names the octave on
  a press).
- **Tests:** `constants/circleOfFifths.test.ts`,
  `CircleOfFifths.svelte.test.ts` ("notes mode"), `pianoDiagram.test.ts`,
  and the notes-mode browser tests in `tests/e2e/instruments.spec.ts`.

## What shipped: a note on the guitar (2026-12-11)

Kevin, stepping through the views with the new arrows: "when I get to
guitar chords, I don't see a guitar chord." In chords mode every key's
chord in every built-in style drew its shape (checked in a fresh browser,
on a slow link too); the gap was notes mode, where the guitar readout had
drawn nothing for a single note since it shipped and wrote the name
instead.

- **A single note is one string and fret** (`utils/guitarNote.ts`): the
  string that plays it nearest the nut, so the notes of the open position
  sit there (middle C is the B string's first fret), and above that up the
  top string with the note's fret the first one drawn ("10fr"). The pitch
  is the sounding one. It needs no finder, so it is there at once.
- **Its picture** is the chord diagram's with one dot, or a ring for an
  open string, and no crosses: `chordDiagram` takes a shape with one
  string in it for a note. Its name reads "D4 on the guitar: xxxx3x".
- **Still written out:** two notes held at once, and a note off the
  guitar (under the low E, or over the top string's twenty-fourth fret).
- **My calls, Kevin's to change:** the place nearest the nut (a guitarist
  might play the same note higher on a lower string), sounding pitch and
  not the octave guitar music is written in, and the view's name staying
  "Guitar Chord" in notes mode.
- **Tests:** `guitarNote.test.ts`, `chordDiagram.test.ts`,
  `CircleOfFifths.svelte.test.ts` ("notes mode") and the arrows' browser
  test.

## What shipped: the middle's view arrows (2026-12-11)

Kevin: two small arrows in the center that move between its views, with
feedback on each step that goes by itself and never shows while notes are
playing. The feedback went through three rounds with him the same day and
ended as below.

- **The arrows** are drawn in `CircleOfFifths.svelte` when the host
  listens (`onstepreadout`): a pair at the foot of the hole, under
  everything the readout draws (a five-row guitar shape ends above them),
  so they are there whatever shows, a chord held included. Each is a
  `role="button"` group with a round hit area; Enter presses one from the
  keyboard (Space is the sustain pedal).
- **The views** are `NOTE_READOUTS` in `constants/circleOfFifths.ts`, the
  one list the UI menu's dropdown and the arrows share: Written, On a
  staff, Both, As a guitar chord, As a piano chord, Off, in that order and
  round the ends (`chordPlayer.stepNoteReadout` through
  `utils/stepThrough.ts`). The setting is the same one, remembered and
  shared as before.
- **A look at the view** (Kevin: show the root chord or root note in the
  UI just chosen, rather than a line of text). For 2.5 seconds after a
  step the readout draws the key's own chord (its own note in notes
  mode) in the new view, silently: the engine holds it as `#preview`, the
  last thing `#readoutChords` falls back to, so the staff, names, guitar
  shape and keyboard draw it exactly as they would a press. No wedge
  lights and nothing sounds. A press ends it at once and it does not come
  back on the release; a latched chord, already in the readout, is what
  the new view shows instead.
- **The view's name** rides with it (`readoutPreview.view`, the circle's
  `viewLabel`): a small badge at the very top of the hole, above whatever
  the view draws, in title case with an ampersand ("Note Names", "Staff",
  "Staff & Names", "Guitar Chord", "Piano Keys", "Name Only"), every name
  the same size, white at 90% on white at 10% with rounded corners. SVG
  text has no box, so the badge's width is the text's own
  (`getComputedTextLength`, read in an attachment) plus the padding;
  reckoning it from the count of letters left the padding uneven (3 px
  round "Note Names", 10 round "Staff").
- **On a phone** the arrows' hit area is about 18 px across: small, as
  asked; the UI menu's dropdown is the roomy way there.
- **Tests:** `stepThrough.test.ts`, `constants/circleOfFifths.test.ts`
  (the views and their names), `CircleOfFifths.svelte.test.ts` ("the
  arrows that change the middle's view"), and a browser test in
  `tests/e2e/instruments.spec.ts`.

## Phases

### Phase 1: the instrument and its page (first release)

- `src/lib/utils/chordNotes.ts` (+ tests), `circleGeometry.ts` (+ tests),
  `src/lib/constants/circleOfFifths.ts` (the data), `ChordPlayer.svelte`
  (device: screen, circle, the 7 pad, mode toggle, key center buttons,
  the piano's Sound / Effects / Presets / Volume menus shared, a Chords
  menu and a Circle menu), `src/lib/audio/chordPlayer.svelte.ts` (the
  small state: mode, voicing, seventh, strum, key center; sounding chords;
  plays through `piano`; remembered per browser).
- `/chord-player` page: page copy doc `chord-player-page`, the device in a
  docked panel, the keyboard and pointer play, works signed out.
- Nav Instruments menu and footer row, `isIndexablePath`, sitemap,
  robots and vercel.json rules, smoke rows, the user doc `chord-player`
  (seeded), `PAGE_COPY` and `COPY_PAGES`.
- The `/built-with` credit: the circle geometry after Eric Coleman and
  Håken Lid, the idea after Quinn Raymond's Q-RAY, as the original credits.

### Phase 2: tempo and the progression pad

Shipped 2026-10-03 (see "What shipped: phase 2" above); phase 3 shipped 2026-10-04.

- Timing menu (the metronome engine, tap tempo, time signature, click).
- The progression pad with hold-quantized beats and rests, measures,
  playback with click, undo/clear, MIDI export on a shared format-0
  writer. Per-browser persistence; saved progressions for signed-in users
  (`progression` table, migration 0069).
- Diatonic highlighting and Roman numerals.

### Phase 3: everywhere the piano is

- "Chords" as a source on the looper and the Idea Recorder with its own
  panel and toolbar button; settings saved with ideas and loops; the
  recorder's and looper's docs and user docs updated.
- The home page demo (`ChordPlayerDemo`, the circle alone with the site's
  preset, no pad), beside the piano demo.
- Phone layout: the circle fills the width, the menus in the wrench menu
  as the piano's.

### Later, if wanted

- Voicings the original planned: sus2/sus4, sixths, add9, power chords.
- "Wait for me" learn mode and auto-play demos of public-domain
  progressions (the original's Phase C).
- A strum direction and per-note velocity curve; chord inversions by
  dragging within a wedge.

## Decisions taken

- **One engine, not a copy.** The chord player does not get its own
  samples, effects or presets; it drives the piano's. A preset saved from
  either is a preset of both.
- **The circle and the piano on one page?** No: each has its page; on the
  looper and the recorder they are two panels sharing one sound. Playing
  the circle while the piano's panel is open is fine (same engine).
- **The original's oscillator voices are not ported.** The piano's Synth
  Lead and Pad cover the ground; sine/square/sawtooth as separate voices
  would be a step down from what the piano already has.

## Decisions to confirm

- The wedge-to-key mapping for computer-keyboard play (twelve positions:
  the number row 1–0 then - = for majors, Q–] for minors?).
- Whether the diminished ring is drawn in phase 1 (the original has the
  data but its UI shows two rings; a third thin ring is easy).
- Whether a saved progression should be an idea kind, like a loop, so it
  shows in the Idea Recorder's list, or its own table (the doc assumes its
  own table).
