# Audio engine

`src/lib/audio/engine.svelte.ts` — `StemEngine`: one `AudioContext` at
32 kHz, one `GainNode` per stem, every source scheduled against the same
clock timestamp on play, so sync is sample-accurate by construction. Public
fields are `$state`, so components read `engine.position` directly.

- **Progressive load.** `load()` seeds `engine.stems` from the manifest
  (duration, channels and peaks recorded at upload travel with each stem)
  and fills each entry in as its file decodes. Rows and waveforms render at
  once, dimmed and labeled "decoding…"; play and seek enable when every stem
  is ready — a partial mix is not the song.
- **Loading is three stems at a time** (`LOAD_CONCURRENCY`): fetch and decode
  overlap; more in flight only raises peak memory. The manifest URL is the
  AAC playback rendition when one exists (docs/uploads-and-blob.md), which
  on a 50 Mbps connection took a six-stem song from 68 s to 9 s.
- **Memory is the binding limit**: ~128 KB per second per channel at the
  32 kHz context, so a 4-minute stereo stem is ~60 MB decoded. There is
  no cap a band meets: `MAX_STEMS_PER_SONG` (256) is a sanity ceiling on
  the reorder schema and the reserve step (Kevin lifted the cap of 32 on
  2026-10-12; failed uploads do not count). Instead the app reckons the
  decoded size (`decodedStemBytes`, duration × channels × 32 kHz × 4) and
  says so: the uploader notifies after a batch that takes the song past
  `STEM_MEMORY_SOFT_BYTES` (a gigabyte), and the player shows a note
  under its header when the estimate passes the device's budget
  (`stemMemoryBudget`: a quarter of `navigator.deviceMemory` where Chrome
  reports it, else the gigabyte). Blob serves files with a 30-day cache
  header, so repeat loads are decode time, not download time.
- **When the browser runs out of memory** there is no event to catch: iOS
  kills the tab and reloads it, Chrome shows its error page. So `load()`
  writes a marker to sessionStorage (`stemshovel.loading`: the stem ids,
  the count, the estimate, the time) and clears it when the load ends
  either way; a marker for the same stems less than fifteen minutes old
  found at the next load means the last never finished, and the engine
  sets `lastLoadDied`, the player says so ("the last attempt to load this
  song in this tab did not finish…"), and a warning goes to Sentry with
  the count and the estimate. A load left on purpose takes its marker
  with it (2026-12-02): the player closed (`dispose`), a new load begun
  in the same player, or the page left or reloaded (`pagehide`, which a
  tab that died never fires). Before, leaving a long load and coming
  back within the fifteen minutes read as a death, and a song of thirty
  stems takes long enough to load that this was most of the reports. A
  load that fails outright is reported to
  Sentry too, and when the error is a RangeError, mentions memory or
  allocation, or the song is past the soft gigabyte, the message under
  the player says the browser may have run out of memory and what the
  song weighs. sessionStorage survives a reload in the same tab, which
  is the case that matters.
- **Dual-mono files collapse to one channel** after decoding
  (`lib/audio/mono.ts`): if every L/R sample pair is within 1e-3, the stereo
  buffer is replaced by a mono one; real stereo is untouched.
- **Sections timeline** (`SectionTimeline.svelte`): when a song has
  sections (`song.sections`, `[{ name, start }]` in seconds), a row above
  the stems shows a block per section on the same grid as a stem row, so
  the blocks sit over the waveforms, labeled with a short form of the
  section's name (`utils/sectionLabels.ts`: In, V1, Ch1, V2, Br, Out —
  `sectionAbbreviation` plus an occurrence number when a name recurs; the
  full name when the block is wide, by a container query, and on hover).
  The name is the section's identity, the chart's `## Name` heading
  (the roman-numeral `index` the rows once carried is gone: barmark
  identifies a section by its name); the block containing `engine.position`
  is highlighted and clicking one seeks to its start. Members edit
  names and start positions (in any position format, see below) in song
  settings; the `saveSections` command sorts by start and refuses two at
  the same time.
- **Tempo, key and time signature** are timed changes on the song
  (`song.changes`, `[{ kind, start, value }]`, kind `tempo | key | meter`),
  edited in song settings as rows of time (`m:ss.s`), kind and value; the
  `saveChanges` command sorts them and refuses two of a kind at one time.
  The timeline row draws one lane per kind that actually changes
  (`timelineKinds`: more than one change, or one that starts after 0:00 —
  a single change at 0:00 is the song's fixed value and only the header
  shows it), a marker per change clipped at the next of its kind, and
  highlights and names what is in force at the playhead. The row shows
  only when a song has sections or such a lane.
- **Position formats** (`lib/utils/formatTimecode.ts`, `parseTimecode.ts`,
  `parseBarsText.ts`, `lib/audio/measures.ts`, `lib/audio/readout.svelte.ts`):
  the transport's readout shows timecode (Logic's `[hh:]mm:ss:ff.sub` at the
  song's frame rate, 80 subframes a frame) or bars (`45 | 1`). A song with a
  tempo and a time signature shows bars by default and timecode otherwise;
  clicking the readout switches and the choice is remembered per browser
  (`readoutMode()` resolves the automatic default). The same mode drives the
  tooltips and how section and change times display in settings, and the
  editors show full precision (`45 | 1 | 0.5`). When typing, timecode
  (three or four colon groups), bars (a `|`, spaces allowed, needs the
  grid) and plain digital time (`1:23.4`, `83`) are all accepted. Times
  are stored as seconds to a tenth of a millisecond, finer than a
  subframe; a row saved without editing its text keeps its exact seconds. Section tooltips give the span in
  bars when a grid exists ("8 bars 2 beats"). Tempo is beats per
  minute where a beat is the meter's bottom number, so 6/8 at 120 is 120
  eighths a minute; beats are integrated across tempo changes and the bar
  count restarts at each meter change. `song.startAt` is where bar 1 begins
  (leading silence, a count-in — set it from the playhead in song settings)
  and `song.endAt` the song's end for the total; both draw as dashed lines
  on the timeline. Before the start the count runs through bar 0, -1, … as
  a DAW does.
- **MIDI view** (`lib/audio/midi.ts`, `MidiRoll.svelte`, `MidiBadge.svelte`):
  a stem with a MIDI file shows a "MIDI" chip beside its name; clicking it
  swaps the row's waveform for a piano roll of the file's notes on the
  song's time scale (same seek and keyboard behavior), and back. The file
  is fetched from Blob and parsed in the browser once per URL — a small
  SMF reader that merges tracks, follows tempo changes and keeps note
  on/off only. The file's 0 is drawn at `song.startAt` (`rollNoteSpan`,
  2026-11-05): a DAW exports MIDI from bar 1, while the recording may
  carry a count-in before it, so without the shift the notes sat early by
  the count-in.
- **Tempo, key and time-signature detection** (`src/lib/audio/analysis.ts`):
  while stems upload, each decoded buffer yields an onset-strength envelope
  (spectral flux, 2048-point FFT, hop 256 = 125 fps) and two chroma
  profiles (8192-point FFT over the five octaves A2 to G♯7, and a
  16384-point bass one over A1 to G♯3; spectral peaks only, each frame
  normalized, so drums do not smear them; weighted so that no pitch class
  gains from the band's shape, and without the stem's rests: "The key's
  lean to B" below); the batch's features are summed and analyzed
  as one mix: tempo by autocorrelation of the detrended envelope over
  50–210 bpm, candidates outside 80–170 held back (the half- or
  double-time lag often correlates as well as the beat; tuned on MMKK's
  real mixes) with a gentle log-normal around 120, refined by a parabola and then by
  the autocorrelation peak at 2, 4, 8, 16 and 32 beats (each pins the
  period to 1/k frame), which is what makes DAW tempos come back exactly;
  meter by a vote of the stems: each stem's raw envelope compares its
  autocorrelation at 3+6 beats against 4+8 and leans one way, the leans
  are combined weighted by their size (a flat kick abstains, a riff with
  a three-note feel cannot outvote the rhythm section; before, the summed
  envelope tipped a user's 4/4 song to 3/4), and 3/4 needs a 3 % win. The
  meter confidence is the agreed lean; under 0.15 the song page asks the
  AI to listen as well, waiting for the mix to render after an upload (up
  to three minutes), and its answer shows with "Use these". Key by correlating the chroma with
  the Krumhansl-Kessler major and minor profiles, the bass chroma deciding
  between a key and its fifth when they rank level. Measured on MMKK's
  mixes (2026-09-16): every declared tempo exact, four of five keys right
  (Mop Heart hears E where A is declared), the 3/4 song in 3/4. Only the first 90 s are
  analyzed. The uploader hands the result to the song page: a song with
  no tempo/key/meter changes yet gets them at 0:00 and a long notice says
  so; one that has them only hears the detection. Tests use synthetic
  click tracks and chords. The synthetic test loop in `static/stems`
  (100 bpm, D) is detected exactly. **Scan stems** in the song's settings
  runs the same detector on `engine.buffers()` (nothing is fetched again):
  empty settings are filled at once, filled ones get a replace offer that
  keeps rows after 0:00.
- **Detect chords** (`src/lib/audio/transcribe.ts`, `src/lib/audio/chords.ts`):
  in song settings, once stems are decoded and the song has a tempo and a
  time signature. The stems weighted as tonal are summed, resampled to
  22050 Hz and transcribed to notes in the browser with Spotify's Basic
  Pitch (Apache 2.0; model files in `static/basic-pitch`, TensorFlow.js
  loaded on demand, pre-bundled in dev by `optimizeDeps`). Each bar's notes
  become a pitch-class profile (duration × loudness, the lowest note
  doubled as the likely root when it sounds for at least 15 % of the bar,
  so a pickup into the next chord does not rename this one) matched
  against chord templates (major, minor, 7, maj7, m7, sus4, 7sus4, sus2,
  dim, aug, 5); a template tone under 12 % of the profile counts as
  missing (a power chord's faint harmonic is not a sus2), a chord rooted on
  the bass gets a bonus, the previous bar's chord is kept when it fits
  nearly as well, and a bass outside the chord shows as a slash chord.
  Consecutive equal bars merge; the result shows as `| D | A | Bm | G |`
  lines. Tuned on Peaceful Dreams against its chart: the verse roots match
  bar for bar; the intro's D pedal still wanders. Takes a few minutes on a
  CPU-only browser, tens of seconds with WebGL.
- **Notes transcribed on the server** (`src/lib/server/notes.ts`): after a
  song's renditions and mix, and from the song page as a backstop for
  members, `ensureSongNotes` downloads the stems' renditions, weighs their
  tonalness on 30 s, and transcribes the weighted mono of the tonal ones
  with Basic Pitch in 60-second segments, appending to `song.notes_json`
  and advancing `notes_done_seconds`; it stops after 200 s of work and the
  next trigger carries on, `notes_key` (the mix key of the stems) marking
  completion, a fresh stem set starting over. The model runs in a **child
  process** (`process.execPath --input-type=module -e …`, packages by
  `import.meta.resolve` URL, the model from `/basic-pitch` on our own
  origin): TensorFlow.js on the CPU is about a minute of solid compute per
  minute of audio, and in the server's own event loop it stalled every
  other request on the instance (a docs page took 18 s; 2 s with the
  child). Skipped for no-AI songs. `songNotes` (a remote query, members)
  hands the notes to the page, which uses them when complete and falls
  back to transcribing in the browser otherwise.
- **Draft chart with AI** (`draftChartWithAi`, `draftChart` in
  songs.remote.ts): the transcribed notes per bar (`describeBars`: pitch,
  octave, seconds sounding, loudness), the template matcher's chords as a
  hint, the song's tempo/key/meter, its existing sections (as bars) and up
  to two of the account's own charts with their sections go to
  **`anthropic/claude-fable-5-1`** through the AI Gateway, which names the
  chord in every bar, the sections (index, name, start bar), a
  progression per section and a chart in markdown. A frontier text model
  reading the notes beat everything else on Peaceful Dreams' first 48
  bars (roots right: Fable over notes 43, template matcher 38, Gemini
  over notes 38, Gemini listening to the audio 23), and on the full song
  its verse, chorus and second verse match the band's chart bar for bar.
  The chords come back as one space-separated string ("D5 % A5 …") and the
  chart is capped, so the answer is a fraction of its earlier 11k tokens.
  An answer with no text is asked for once more; empty twice (the
  gateway's safety filter stops a few acoustic recordings reproducibly,
  bench Study 38, finish reason `content-filter`; `length` when the output
  budget ran out), the draft is the chart built from the detected chords
  with `stopped: { reason }` and a leading warning that says why
  (`utils/draftStopped.ts`), each empty answer logged with its finish
  reason; Generate chart again is the retry.
  The action sits in the Chart panel's ⋯ menu (next to the edit button;
  while a run is listening or drafting the menu shows its progress and a
  Cancel) and in song settings; it runs Detect chords first when that has
  not happened, and the draft renders in the panel above the chart.
  "Save sections" writes them (bars → seconds on the grid; confirms when
  sections exist); "Save as chart" writes the chart document (confirms
  when one exists; `saveChartDraft`). Five drafts per user per hour;
  logged to `ai_request` as `chart-draft`. On Peaceful Dreams the draft
  kept the song's ten sections at their bars.
- **Ask AI to check** (`src/lib/server/aiDetect.ts`, `askAiAboutSong` in
  songs.remote.ts): a member sends the rendered original mix and the
  song's score to `google/gemini-3-flash` through the AI Gateway, with
  the song's tempo and time signature as facts for following the bars;
  the JSON answer (the key and `keyChanges` as `{at, key}`, the chart's
  meter, its tempo mark and later marks as `tempoChanges`, notes) shows
  under the changes editor with "Use these", which saves the values into
  rows at once. The button is disabled on a song without a score, and
  the answer keeps tempo and meter only where the chart states them
  (below, "The song-check reads the chart"). Ten per user per hour;
  needs `AI_GATEWAY_API_KEY`, otherwise hidden. Every call is logged to
  `ai_request` (prompt text, reply, parsed answer or error, duration,
  tokens) and listed on `/admin` for review.
- **Documents in the panel** (`SongDocPanel.svelte`): one component reads
  a chart, lyrics or notes document (its sanitized HTML) and, when
  `editing`, mounts `MarkdownDocEditor` inside a form on the `saveDoc`
  remote form, so the document is edited without leaving the song; a save
  re-renders through `refreshAll()`. The form's fourth kind, `mynotes`,
  is the signed-in person's private note on the song (`song_user_note`,
  loaded as the page's `myNote`): any viewer of the song keeps one, and the
  save answers with the rendered `html` as well as the version. In the panel the editor runs in
  its `mode="embedded"`: autosave (a save 1.5 s after the last change, ⌘S
  at once; no Save button or version, except the Save that confirms an
  emptied document), no title, the hint as the ⓘ tooltip, no shading, the
  text keeping the reading view's margin with the block buttons tucked
  into the panel's padding while the editor is hovered or focused, and no
  Done (the toolbar's check button and Escape close instead). The box is
  bounded (70vh) and scrolls inside, in both modes, and while editing an
  "Edit mode" badge is anchored to its bottom-right corner, outside the
  scrolling form. The default `"standalone"` mode is the full-page editor.
  The page renders only the
  active document (a remote form attaches to one element) and closes it
  through the panel's exported `close()`, which waits a serialize debounce
  (the WYSIWYG writes markdown 250 ms after a keystroke), saves what is
  unsaved and then leaves edit mode; a save marks the editor clean only if
  nothing changed while it was in flight. The `[doc=songDoc]` route and
  the user docs keep the full-page editor with its Save button.
- **Comments** (`CommentTimeline.svelte`, `lib/remote/comments.remote.ts`):
  the documents panel has a Comments tab (scrollable list, newest last,
  author, date, an "edited" badge, the position as a link that seeks) and
  a + button opening one popover for posting and editing (title, text,
  position typed in any format and read against the song's grid on the
  server). Ctrl / ⌘-click or right-click on a waveform or MIDI roll opens a
  menu at the pointer with "Seek here" and "Comment here" (position
  prefilled): `PointerMenu.svelte`, a `ContextMenu` whose trigger is a
  hidden anchor at the pointer (`at`), so the menu is a native popover on
  the top layer (above a popped-out panel) that flips at the viewport's
  edges and closes on a click outside or Escape. The player owns the stem
  rows' menu ("Seek here" is its; the page adds "Comment here" through
  `contextItems`); the page keeps the Comments row's and a demo's. Located comments draw as icons on a row under the last stem,
  on the waveform column, over the mix's waveform (`engine.mixPeaks`, the
  decoded stems summed by `computeMixPeaks`; `combinePeaks` stands in from
  the stored per-stem peaks until then); clicking one marks the point with
  a line and opens a card anchored to the icon. The row seeks like a stem.
- **`mix()`** returns the audible mix (effective gain per stem with mute,
  solo and fader folded in, silent stems omitted, and master) for the
  server-side MP3 mixdown (docs/uploads-and-blob.md).
- **`remove(id)` and `relabel(id, label)`** let the player drop or rename a
  stem without re-decoding the rest. `StemPlayer` identifies what it has
  loaded by stem id + url: a refreshed load with the same stems relabels in
  place, a removal drops one stem, anything else is a full load.
- **Keyboard.** Space is the transport from anywhere except text entry
  (`#lib/keys.ts` decides what counts as text entry; the project playlist
  player uses the same rule; buttons activate with Enter); Home returns to the start; M / S toggle
  mute / solo for the focused row; arrows seek on a focused waveform.
- **Peaks**: `lib/audio/peaks.ts` reduces a buffer to 1024 max-abs bins; the
  same function runs in the browser after an upload and the result is stored
  on the stem row.
- The engine is loaded from an `$effect` with `untrack()`: `load()` reads
  the engine's own `$state` synchronously, and letting those become
  dependencies would re-run the effect mid-decode.
- The waveform canvas uses `{@attach}`; the attachment gets the 2D context
  once and a nested `$effect` redraws.

## The tempo ladder (2026-10-29)

stem-bench Studies 9 and 10 (FINDINGS.md, "AI features") measured the
detector's one remaining tempo failure class on both corpora: every miss
was the right grid counted at another level — exactly half of a declared
224, exactly two thirds of a declared 145, every 6/8 item read at 1.5×
because the meter vocabulary (`"4/4" | "3/4"`) had no compound rung to
land on while the declared settings accept 6/8 already. The bench's
proposal (docs/tempo-grid-plan.md) is built in part: the detector keeps
its summed-envelope autocorrelation (it beat every per-stem and neural
alternative) and gains a ladder; beat timestamps and a neural tracker
are deferred until a tempo map for drifting live recordings wants them.

- **Subdivision: tried and withdrawn (v0.200.0 to v0.259.8).** From
  v0.200.0 `analysis.ts` tested the detected beat lag L for a three-feel
  on the summed envelope's autocorrelation (sub-beat: ac(L/3) > 1.15 ·
  ac(L/2) and ≥ 0.55 · ac(L); super-beat: ac(1.5L) > 1.05 · ac(2L) and
  ≥ 0.2 · ac(L), which re-picked the pulse at 1.5L), and either firing
  made `tempo.subdivision` 3 and `detectMeter` answer 6/8. stem-bench
  Study 36b found that call false on 63 of 223 plain 4/4 songs (the
  sub-beat test fires on straight running eighths of a log-compressed
  flux envelope) and, when it named 6/8 on a true 6/8 song, strict on
  the bar on 2 of 21; Study 40 swept the second witnesses the app asked
  for (a duple-bar autocorrelation witness and the sub-beat thresholds)
  and none separates true 6/8 from false, while dropping every 6/8 call
  loses within two songs of the best witness on every count (strict
  bars 95 → 112, folded 176 → 200, meter class right 180 → 217 of 261).
  The witness also drops the textbook 6/8 (the app's synthetic
  fixtures): with the dotted quarter as the kept beat the 6/8 bar is 2L
  and two bars 4L, so the "duple" side is always the strong side on a
  real 6/8 and the witness kept 6/8 only where the beat was misread. So
  the tests, their constants and the re-pick came out in v0.259.8: the
  detector reads a straight pulse and 4/4 or 3/4 by lean, 6/8 is the
  musician's to declare (the settings and the compound tempo unit are
  untouched), and `tempo.subdivision` is always 2 (the type keeps 3 for
  the rung text's sake). Silence gives bpm 0.
- **Alternates.** `tempo.alternates` lists the rungs ×2, ×½, ×1.5, ×⅔
  and ×3 of the chosen bpm with the autocorrelation at each rung's lag
  relative to the chosen one as `strength`; the song page shows the
  strong ones ("112 bpm, or 224 counted in eighths") through
  `utils/tempoRungText.ts`, whose labels follow the beat's
  perspective: a straight beat (a quarter) shows ×2 "counted in
  eighths" and ×½ "in half notes"; a compound beat (a dotted quarter)
  shows ×3 "counted three to the bar" (its eighths) and ×1.5 "in
  quarters" (the hemiola). The other rungs are left out of the text on
  each side (straight running eighths correlate at three eighths too,
  1.02–1.10 on a 4/4 at 120, so "or 80 counted in dotted quarters"
  would mislead on a straight song; and twice a dotted quarter is
  nothing a musician counts, which v0.200.0 printed as "or 149 counted
  in eighths" on a 6/8 at 75). The array keeps every rung.
- **One comparison, three surfaces.** `utils/tempoLadderMatch.ts`
  decides whether a declared tempo and a detected one are the same
  grid: direct, ×2 and ×½ always; ×1.5 and ×⅔ only when the song's
  own time signature is compound (`utils/isCompoundMeter.ts`); ×3,
  "counted three to the bar" (224 in 3/4 against a detected 74.7, the
  bar heard as one beat), only when it is triple
  (`utils/isTripleMeter.ts`). The gates are the declared meter's and
  never the detector's own subdivision flag: stem-bench Study 11b
  (2026-10-29) caught that flag firing at a two-thirds-wrong pulse
  whose third is the song's true eighth (145 heard as 96.7), where it
  excused exactly the gap the warning exists for; and a test at the
  declared tempo's lag, the bench's first proposal, mirrors the same
  confound on a straight song with running eighths declared at two
  thirds (the declared lag's third is again the eighth grid). A gate
  on the band's own meter has no acoustic confound and is a strict
  subset of what shipped in v0.200.0. At a 3:2 or ×3 rung the time
  signature counts as agreeing too (6/8 against 3/4 is the count
  difference itself). It sits behind `settingsChartDisagreement` (a chart marked ♩ = 112
  against settings of 224 no longer warns; the tolerance is the larger
  of 3 bpm and 2 %), the Scan stems offer (the
  stems "agree with your 224 bpm, heard as 112 counted in eighths" and
  the tempo is not offered for replacement) and the upload-time notice
  when a song already has settings. The declared value stays
  authoritative as the band's intent; the ladder only stops the app
  calling an equivalent count a mismatch. stem-bench Study 11 validates
  the rule's false-accept rate and the subdivision test on both corpora.

### The finer bar on a song with no settings: tried and withdrawn (2026-11-10)

v0.258.0 passed the stems scan's detection through a `preferFinerBar`
rule on a song with no settings: when the detected beat's ×2 rung was
nearly as strong as the beat's, the tempo was doubled, on stem-bench
Study 36b's observation that a wrong bar is a half bar far more often
than a double and Study 37's that a chart at half the bar loses no
chord. The bench's Study 40 then swept the rule on the 261-song census
at the detector's own tempo and found it net negative at every
threshold (at a share of 0.85: 12 bars made right, 34 made wrong;
strict bars 95 → 73): the detector's ×2 rung is the wrong octave as
often as the right one, and its strength does not mark the half-bar
readings. The 36b observation was about the TRACKERS' half bars,
which are merge-safe because a tracker's beat is the beat. The rule,
its constants and its tests came out in v0.259.8; the scan saves the
detection as read. The bench's standing recommendation is the larger
one: on full-band material take a tracker's bar as read (Study 38),
which docs/bench-brief-one-tracker-2026-11-10.md asks the bench to
settle for Beat This small.

## One tempo for the page

The metronome engine's `bpm` (`lib/audio/metronome.svelte.ts`, remembered
per browser) is the session tempo (Kevin, 2026-10-04): every instrument
on a page follows it unless told not to, each at a ratio of it
(`constants/tempo.ts`, `TEMPO_RATIOS` ½, 1, 2), so the drums, the chord
player's arpeggiator, the progression pad, the piano's click and the
looper agree on the home page, the recorder and the looper page alike.

- **The drum machine** keeps `project.bpm` (saved with the beat) and
  exposes `bpm`, the tempo it plays at: the session's at `tempoRatio`
  while `followTempo` (on by default, both per browser in
  `utils/drumMachinePreferences.ts`; the controls sit on the caret of the
  Tap Tempo split button at desktop and in the phone's tempo menu), else
  the beat's own. Its own controls
  (`setBpm`, Tap) set the beat's tempo and, while following, the session's
  through the ratio; a beat that arrives with a tempo (a preset, a saved
  beat, a song's, undo, the home demo, a share link) adopts it into the
  session (`#adoptTempo`); the remembered project does not, the session's
  own memory being the newer one. The drum machine listens to the
  metronome (`metronome.listen`) and, while following, keeps `project.bpm`
  at the tempo it plays at (so a saved or shared beat carries the tempo
  you heard) and refreshes the bus, so the tempo-synced delay follows.
  Switching following off keeps the tempo the beat was playing at as its
  own.
- **The chord player's arpeggiator** steps at `metronome.bpm ×
  chordPlayer.tempoRatio` (the Tempo select in its menu; presets and demo
  setups carry the ratio); the pad plays at the session tempo.
- **The looper** owns the bars: while unlocked its tempo follows the
  session and its own controls set the session; with layers the page's
  effect holds the session to the loop (`syncTempo`), and a drum machine
  that is not following is set too.
- The metronome and the drums still never play together (starting one
  stops the other); a drum machine not following takes the metronome's
  tempo then, as before.
- **Swing too** (Kevin, 2026-10-04: recording in the looper or the
  recorder wanted the drums and the chord player swinging together):
  `metronome.swing` is the session swing (in the preferences; the click
  itself stays straight), told to the same followers. The drum machine
  following keeps `project.swing` at it, its slider sets it, and a beat
  that arrives adopts its swing into the session with its tempo; the chord
  player's one swing is simply the session's (set from its arpeggiator or
  strum menu, kept by the metronome rather than its own key), so a preset
  or demo with a swing moves the drums' too while they follow.

## iOS and the ring/silent switch

iOS silences the Web Audio API under the ring/silent switch but lets media
elements play, like a music app. The recorder, the demos and the project
playlist use `<audio>` elements, so they play on a muted phone; the stem
engine runs on an `AudioContext`, so it did not. Before it plays, the
engine calls `playThroughSilentSwitch()` (`src/lib/audio/`): on iOS it sets
`navigator.audioSession.type = "playback"` (the AudioSession API, Safari
17+), and where that is missing it starts a silent looping `<audio>`
element on the same gesture, the older trick that moves Web Audio onto the
media channel. The session type is set on every play, because the recorder
sets it to `"play-and-record"` before `getUserMedia` (WebKit refuses to
capture under `"playback"`: "AudioSession category is not compatible with
audio capture", seen on 2026-09-19 after playing a song and then opening
the recorder in the same tab), and either page may follow the other in one
document. `src/lib/utils/audioSession.ts` is the accessor. Nothing detects
the switch itself: no web API exposes it.

## Several keys (2026-10-11)

A feature request (2026-10-07: a song in C that passes through A♭, F and
E♭; "I'd like it if I could override the detected key with something
like `C major (also A♭ major, F major, E♭ major)`") and Kevin's note
that the timeline showed only the key in force. The data model already
kept keys as timed changes; what was missing was a detector for more
than one and a display that names them all.

- **The key's lean to B (2026-11-30).** A user reported new songs coming
  out in B whatever they were in. Two things in `chromaOf` made a fixed
  key out of anything that is not a note. The band ran 110 Hz to 4.2 kHz
  with every bin counted alike: a semitone is as many bins as it is hertz
  wide, and the band ended just above the top B, so B owned 117 bins to
  D's 66 and noise of any kind (hiss, cymbals, a snare, a breath) came
  out with B on top (a flat spectrum read as A♭ minor, A minor, B minor
  or B major; MMKK's drum stems alone read B♭ major in every song). And
  each frame is normalized before it is added, so a frame of a rest
  counted as much as a bar of the song: a noise floor voted the noise's
  key, and mains hum votes B outright (60 Hz and its harmonics at 120,
  240 and 480 Hz sit on B, 180 and 360 on F♯): a part in G that sounds
  half the time over hum 50 dB down read B minor. On a real song with
  many stems (dev, "I Just Wanna Be Yours") the vocal and reverb stems
  each read A♭ minor or A minor on their own. Now a band is a whole
  number of octaves from the lower edge of an A (every class owns the
  same semitones); a peak is weighted by 1/f (each semitone the same
  weight however many bins it spans) and the band's first and last
  octave fade in and out as a raised cosine (the two fades an octave
  step apart sum to one, so a sloped spectrum piles onto neither end);
  and a frame more than 30 dB under the stem's own loudest frame is a
  rest and is skipped (`restFloor`: measured per stem, over the whole
  stem, so a quiet stem is heard and a ten-second stretch of rest is all
  rest). A fade over the whole band was tried and lost the bass's say
  (Mop Heart's key change went). Measured on dev's six songs with keys
  typed by hand, on the upload's path: all six starting keys right (five
  before: Mop Heart reads A now, and keeps its change to B at 100 s);
  noise of any slope stays level (the largest class under 1.4 times the
  smallest, the grain of the lowest bins; it was 1.8 to 1.95, rising
  class by class to B). Drums alone still read as some key (F minor on
  MMKK's kit): summed with pitched stems a level chroma moves nothing,
  since the correlation ignores a constant. Confirmed afterwards on
  the reporter's own two stems (a guitar and a vocal, a song in E on E,
  B, A, G♯m and F♯m): B major on the detector as it was, E major on
  this one. The files have no hum and are in tune (the vocal 9 cents
  sharp at its median): the vocal sits on B, the key's fifth, and gave
  the old band's lean to B a second push. What is left on that song is
  the profile's own limit: the starting key is E by a narrow margin, the
  verses (G♯m and F♯m alone) are reported as a change to A♭ minor, and
  one chorus as B major. A part that holds the fifth beside a part
  playing the key's chords still reads as the fifth's key in a synthetic
  test, on the old detector and this one alike; the chord model's runs
  name the key where the profile cannot ("The key from the chords").
- **An upload belongs to the song it was started on (2026-11-30).** The
  same report's other cause. The song page's component is kept from one
  song to the next, and the props of a component that is gone still
  follow the page's data, so anything read after an `await` belongs to
  whatever the page shows by then. `StemUploader` and `StemReplacer` now
  take the song (and arrangement) once, when a batch starts: before, a
  later file of a batch was reserved on the song then shown, and the
  batch's detection saved to it (or lost, with a page error, when the
  page shown was the project's). `SongCheck.applyDetection` takes the
  song the batch was uploaded to; when the page shows another, the
  `fillChanges` command sets the detection on that song only if it has no
  tempo, key or time signature yet (the server decides: the page no
  longer holds its rows) and the notice says "for the song you uploaded
  to". Scan stems and the AI's check hold the song they began on and
  drop an answer that arrives elsewhere; `followSong` (from the page's
  `afterNavigate`) forgets a scan result or an AI answer when the song
  changes. Reproduced in a browser on dev: three new songs in one
  project, each given a recording in another key, the next opened while
  the last still uploaded: the second song's key was saved to the third.
- `extractKeySegments(buffer, boundaries)` in `src/lib/audio/analysis.ts`
  takes the chroma of each stretch between boundaries over the whole
  buffer (the tempo looks at the first 90 s; the key looks at all of it),
  `combineKeySegments` sums the stems', `keyScores` gives every key's
  profile correlation for a stretch (lifted a little where the bass sits
  on the tonic), and `detectKeys` finds the best path through the 24
  keys over all the stretches with a cost for every switch (Viterbi,
  penalty 0.35 in correlation units): a stretch on its own may lean to a
  neighbor key (the relative, the fifth), and a stretch where the chroma
  says little takes the key around it, so what comes out is the few keys
  the song moves through, each from where it begins. Tested with two
  chords in one buffer: C major then E♭ major, and repeated quarters
  merge. On the user's own song (Kevin uploaded it on dev, 2026-10-11)
  ten-second windows gave G major → E minor → B♭ major → G major where
  the chart says C, A♭, F and E♭: the relative and dominant neighbors of
  the right keys, the classic weakness of profile matching on a modal
  vamp (Fmaj9–Em7 has no C in the bass), which is why the override
  matters and why the chart's chords would be the better source (a
  chord-symbol parser, later).
- **Scan stems** (song settings) reads the keys at the song's sections
  when it has two or more, else every ten seconds (`keyWindows`,
  `src/lib/utils/keyWindows.ts`), writes a key change where each begins
  (replacing every earlier key change, tempo and meter only at 0:00 as
  before) and summarizes as `keyLine()` (`src/lib/utils/keyLine.ts`): the
  starting key, then "(also …)" with the others in order of appearance.
  The song-info popover's line uses the same. **Upload-time detection**
  (the uploader and the replacer) reads the keys the same way, every ten
  seconds of the batch, so a song gets its keys from the first upload.
- The section timeline's key lane carries the keys as they lie in the
  song (the one in force lit, each label clipping in a short stretch), and
  every lane marker is a button that seeks to where its change begins
  (Kevin, 2026-10-12, after testing the score-read keys: the list of keys
  under the section name went, the lane is the list; the word "keys:"
  stays under the section name as the lane's label when the song has
  two or more keys).
- The override is the rows in settings: add, move or remove key rows.

## The score as the AI's chart (2026-10-12)

**A melody-only opening (2026-11-10).** The read prompt once asked for
`/` in every measure without a chord symbol, and on a score whose first
section is a vocal line with no chords (Kevin's "I Just Wanna Be—Yours")
the model wrote `|: / | / | / |` before any chord: barmark reports "/ has
nothing before it to hold", the grid draws the line as text with a
squiggle, and the score refuses. The prompt now asks for N.C. there, and
`repairLeadingHolds` (utils) turns the cells barmark reports into N.C.,
one at a time from the first, on every read `readChartOfScore` returns,
stored reads included, so Read again repairs a chart read before the fix.

The profile detector kept hearing neighbor keys on Kevin's modal vamp
(above), and Kevin's thought was the obvious one: when a song has its
notation uploaded, go straight to the AI and give it the chart.

- **What goes along.** `scoreForAi(accountId, songId)` in data.ts picks
  the song's first ready MusicXML (`song_notation`), else its first ready
  attachment marked as notation (`song_pdf`, a PDF or an image).
  `askAiAboutMix` takes it as a fourth argument and `loadScore` reads it
  from Blob: a `.mxl` is unzipped with fflate (`musicXmlFromMxl`,
  `src/lib/utils/musicXmlFromMxl.ts`: the rootfile `META-INF/container.xml`
  names, else the first XML outside META-INF), and the XML is boiled down
  by `musicXmlSummary` (`src/lib/utils/musicXmlSummary.ts`) to one line
  per measure of the first part that carries `<harmony>` (else the first
  part): the key signature where it changes (`keyName`: fifths and mode
  to "E♭ major"), the time signature, `<sound tempo>`, rehearsal marks,
  `<words>`, repeats (`|:` `:|`), endings, segno/coda/fine, and the chord
  symbols (root, kind, degrees, bass: "A♭add9/C"; a `<kind text>` wins
  when the file supplies it). A plain text scan, no XML parser, capped at
  12 000 characters. The summary rides in the text part after the
  question, and in the `ai_request` log. A PDF or image goes as a second
  file part beside the mix (Gemini reads both), as long as mix + file
  stay under 19 MB; otherwise, or when the file cannot be read, the
  check runs without it.
- **What the prompt says.** With a chart attached: take the keys from
  it (its key signatures and the chords it moves through), use the
  recording to place each change in seconds by following the bars at the
  tempo heard, counting repeats as played; when the recording and the
  chart disagree, say so in `notes` and answer for the recording. With or
  without a chart the answer now carries `keyChanges` (`{at, key}`, up to
  24): a passing or borrowed chord is not a change, a section that
  settles in a new key or a last-chorus modulation is.
- **On the song page.** "Use these" writes the key changes as key rows,
  dropping every earlier key row when the answer names any (tempo rows
  after 0:00 were already replaced the same way). The card says "The AI
  read the score and listened" and lists the key changes with their
  times. **Scan stems** on a song with a score and the AI at hand
  (`hasScore`: a ready notation file or notation attachment;
  `data.aiAvailable`) calls the AI first (`askAiWithScore`): the answer
  is saved at once when the song has no settings, else offered under
  the rows; when it cannot answer (409, the mix not rendered yet; the
  gateway down) the stems are scanned as before, with a notification
  saying so. **An upload** still gets the detector's result at once (the
  mix renders in the background), then `checkUnsureMeter(d, applied)`
  waits for the mix as it did for a close-call meter and, when the song
  has a score, replaces the detector's settings with the AI's answer (the
  detector replaced nothing: the song had no settings before the upload).
- **A PDF or image is read first (2026-10-12, later the same day).**
  Kevin's chart is a six-page engraved score (guitar, tab, voice) with
  key signatures at bars 1, 15, 19, 26, 33 and 40 (C, A♭, F, E♭, F minor,
  C). Sent to Gemini as a file beside the mix it came back F, A♭, F,
  A♭, F: the model read the lyrics and chord symbols but not one key
  signature. The MusicXML path had worked because the keys reach the
  model as text. So `readChartWithAi(score, bytes, mediaType, who)` has
  the document-reading model (DRAFT_MODEL, Fable) write the PDF or image
  into the summary `musicXmlSummary` makes: one line per measure that
  carries anything, the key from the key signature where it changes,
  time signature, tempo, rehearsal marks in brackets, words in quotes,
  repeats and endings, chord symbols after a colon (since 2026-11-03 the
  read is a barmark chart instead: "The chart read is barmark"). The text is cached
  in Redis (`chart:<sha256 of the url>`, a month; Blob pathnames are
  never reused, so the URL is the version) and logged as `chart-read`
  with the rest. `loadScore` returns `{text, file}`: the summary, and
  the file as well when mix + file fit under 19 MB, so Gemini has both.
  On Kevin's chart the read took 17 s and named C at 1, A♭ at 15, F at
  19, E♭ at 26 and C at 40, missing only the four flats at 33 (it kept
  E♭ through the F minor passage). A read that fails (no `m<n>` line)
  falls back to the file alone.
- **Not done.** A deterministic chord-symbol parser mapping bars to
  seconds would need the tempo map and the repeats played; the model
  does that alignment by ear, which is the point of sending both. The
  chart document (markdown) is not sent: its chords are free text, and
  the model reads a score far better; sending the chart text when there
  is no score is the next step if the keys still come out wrong.

## Detect sections (2026-10-12)

Kevin's next ask after the score-read keys: fill the sections in the
same way, especially when a score is there.

- **Server.** `askAiAboutMix` was split: `loadMix` and `loadScore` fetch
  the mix and the score, and `listen({kind, who, mix, score, chart,
  system, question, schema})` makes the Gemini call with the mix (and a
  PDF or image score) as file parts and the MusicXML summary in the text,
  logs the request and the reply to `ai_request` under `kind`, and parses
  the JSON with the valibot schema. `detectSectionsWithAi(mixUrl,
  context, who, score)` asks for `{sections: [{at, name}], confidence,
  notes}` (up to 64, names up to 40 characters, the first at 0): a
  section is a stretch with its own material or function, boundaries on
  the downbeat to a tenth of a second, a pickup belongs to what it leads
  into. With a score the prompt says to take the sections from the
  chart's rehearsal marks, words, double bars, repeats and endings and
  place them by ear. The question carries the song's tempo and meter,
  the account's section vocabulary (`sectionVocabulary(accountId,
  excludeSongId)` in data.ts: every other song's section names, most
  common first, the top twelve sent) and the song's existing sections,
  to be kept unless the recording plainly says otherwise.
- **Remote.** `detectSections` in songs.remote.ts: members, the same
  gates as `askAiAboutSong` (configured, not `noAi`, the shared
  `ai:<user>` limit of ten an hour, 409 until the mix is rendered).
- **Page.** "Detect" beside "Add row" on the Sections panel
  (`detectSongSections`): with no sections the answer is saved at once
  (`useSectionsAnswer`: starts rounded to a tenth of a second on a song
  without bars; on one with bars they are snapped and kept exact, see
  "Snap to bars")
  and a notification says how many; with sections it shows as a card
  ("The AI read the score and listened. It finds Intro at 0:00, Verse at
  0:14 …") with "Use these" (a `confirm` before replacing, as the chart
  draft's sections do) and "Dismiss". The 409 shows under the rows as
  "The mix is still rendering".

## Snapped to the bar (2026-10-12)

Kevin's test of the score-read keys: many of the key changes landed on
beat four of the bar before, where the model heard the chord come in
early (a pickup, or a timestamp a few hundred milliseconds off).
`snapToDownbeat(grid, seconds, maxBeats = 1.5)` in
`src/lib/audio/measures.ts` moves a time to the nearest bar line when
one is within a beat and a half, forward or back, and leaves a time in
the middle of a bar alone; before `startAt` nothing moves. "Use these"
on the tempo and key answer snaps the tempo shifts and key changes on
the grid the answer itself makes (its tempo and meter at 0 plus its
tempo shifts, with the song's `startAt`), so a fresh song is snapped
too; `useSectionsAnswer` snaps the sections on the song's grid
(`posCtx.grid`), which is null until the song has a tempo and meter, in
which case the times stay as heard. Then the two are drawn together
(Kevin: key changes and section starts line up most of the time, and
none of his did): a snapped key change within a bar's length of a
section's start moves onto it (`snapToAnchor`, `barSecondsAt`), and a
snapped section start within a bar of an existing key change moves onto
that, so whichever is detected second lands on the first.

## Snap to bars (2026-12-08)

A section's start and a key change are stored as seconds in the
recording (`SongSectionSchema`, `SongChangeSchema`), and typed in bars
through the song's grid. Nothing moves them when the grid moves: save a
new start of bar 1 or a new tempo and every row keeps its seconds, so a
section typed on bar 69 reads "69 | 1 | 0.118" once the start is 39 ms
earlier at 180 bpm. The timeline measures a block from its start to the
next one's (`formatBarSpan`), so a song with some rows placed before the
move and some after reads "8 bars 0.1 beats", "7 bars 4.9 beats" (a
member's report, 2026-12-07; the tooltip was telling the truth).

- **The test.** `slippedBarLine(grid, seconds)` in
  `src/lib/audio/measures.ts`: the nearest bar line when the start is
  within a fifth of a beat of it (`SLIP_BEATS`) and not on it (the
  grid's own slack, a thousandth of a beat), else null. A fifth of a
  beat is short of a sixteenth-note pickup, which is typed on purpose,
  and covers the twentieth of a second below. Before bar 1 nothing
  moves: the song's own rows at 0:00 belong there.
- **The editors.** `snapRowsToBars` (utils) applies it to an editor's
  rows. The Sections tab counts its rows (`SongSections.offBar`) and the
  Tempo & key tab its key changes (`SongChanges.offBar`); when the count
  is above zero a line says so with **Snap to bars**, which rewrites
  those rows (text and exact seconds) and notifies that they are not
  saved yet. Save sections or Save changes stores them. The count reads
  the rows as typed, so a start typed off its line is offered too.
- **Key changes only.** A tempo or time signature row makes the grid:
  moving one moves every bar line after it, and a time signature row is
  a bar line wherever it sits (`barAt` counts bars from it). Those rows
  are never counted or moved.
- **Detected sections stay on their lines.** "Use these" snapped each
  start to its bar line and then rounded it to a tenth of a second,
  which put it up to 50 ms off again (0.15 of a beat at 180 bpm). On a
  song with bars the snapped start is now kept exact; without bars the
  time is as heard and is still rounded.
- **Not done.** Rows do not follow the grid when the start of bar 1 or
  the tempo is saved (the other remedy considered): that would move
  starts placed by ear against the recording without being asked.

## The song-check reads the chart (2026-10-24)

stem-bench Study 4 (FINDINGS.md, "AI features") measured `askAiAboutMix`
against synthesized mixes whose tempo, meter and key are true by
construction. Blind, the model pinned tempo to a 120 to 180 bpm genre
prior at confidence 1.0, named wrong keys and found none of six changes;
handed the detector's candidates it echoed them, right or wrong, 10 to 12
times in 12; handed the chart it was perfect on every field and placed
all six changes within four seconds. The feature was a chart-anchoring
tool wearing a second opinion's clothes, so the app now says so:

- **The score is required.** `askAiAboutSong` answers 412 without one
  ("Attach the song's score or chart first"; 412 rather than 409, which
  the page takes as "the mix is still rendering" and waits on). The
  button is disabled with that reason in its title. `askAiAboutMix`
  takes the score as a required argument and throws when it cannot be
  read.
- **Settings as facts, never the key.** The question gives the song's
  tempo and time signature "to follow the bars"; the key is not sent,
  since a handed key was echoed 10 of 11 times even by the better model.
  The prompt no longer asks the model to confirm or correct anything.
- **Tempo and meter from the chart's text, never the model** (since
  2026-10-28, stem-bench Study 7; before that `chartStatedAnswer` kept
  the model's values wherever the chart merely mentioned one, and the
  model echoed the settings' tempo verbatim on chord charts, 47 of 47
  cells, once even under a chart that stated the truth).
  `utils/chartStatedValues.ts` parses the summary's `tempo <bpm>` marks
  and its first time signature (and a band chart's "120 bpm", "♩ = 120"
  or "3/4"), and `chartStatedAnswer` (`src/lib/utils/chartStatedAnswer.ts`)
  substitutes them: the answer's tempo and meter are the chart's, null
  where it states none, whatever the model said; `tempoChanges` keep only
  the model's placements in seconds, as many as the chart has later
  marks, each with the chart's bpm. The model is left with what measured
  perfect: the keys from the chords and where each change falls. Without
  a summary (a PDF the reader could not write out) only the keys survive.
  `AiAnswer.meter` is therefore nullable. On the page a null writes no row
  and, for tempo, leaves the song's later tempo rows alone; the card and
  the notification print only what the chart said. When the song's
  settings disagree with the chart's marks (a tempo more than 2 % off, or
  another meter), `utils/settingsChartDisagreement.ts` adds a warning that
  the key changes are placed approximately: the model follows the bars at
  the settings' tempo, and Study 7 saw placement fall from 3/3 to 1/3
  under a wrong one.
- **The close-call meter check is gone.** The detector's 3/4-or-4/4
  lean under 0.15 used to send the song to the model with the detector's
  meter as a candidate, and the page said "The AI agrees" or "hears 3/4
  instead". Blind meter was the model's weakest field and with a
  candidate it echoed, so the check could only confirm a guess or
  suggest a wrong one with full confidence. `UNSURE_METER` and the meter
  branch of the old `checkUnsureMeter` are removed; `checkWithScore`
  remains for an upload on a song with a score.
- **No confidence.** The field read 1.0 on fabricated answers, so the
  song-check and the sections check no longer ask for it and the cards
  no longer show "(87% sure)".
- **Not changed.** Detect sections still runs without a score (the study
  did not measure it; the chart's rehearsal marks lead when there is
  one). The model stays `google/gemini-3-flash`: the successor tier
  pushes back on wrong tempo and meter candidates but swallows a wrong
  key too, and with the detector owning tempo and meter the swap buys
  little.

## The chart read is checked (2026-10-24)

stem-bench Study 5 (FINDINGS.md, "AI features") composed the real path,
engraved page to chart read to chart-anchored song-check, and found the
chain equals the truth-fed ceiling with a competent reader: the song-check
inherits the read's accuracy one to one, so a bad read anchors everything
after it. Its anatomy also corrected Study 3: the PDF losses were the
bench's own PDF generator dropping every accidental (a WinAnsi font has no
music glyphs), which the model then read faithfully. The app never
rasterized PDFs and now does not plan to; instead the read is checked:

- `utils/chartReadWarnings.ts` reads `readChartWithAi`'s text (a barmark
  chart since 2026-11-03, through `parseChart`, each written bar judged
  once; the `m<n>` summary form for a MusicXML summary) for the
  reader's own "Note:" lines (an unreadable page, a doubt it voiced
  unprompted) and for the dropped-accidentals signature, judged against
  the key in force at each measure (since 2026-10-28, stem-bench Study 6):
  two or more chords rooted on a letter their own key signature alters
  (the first n of F C G D A E B for sharps, B E A D G C F for flats, n ≥ 2)
  yet written bare, while no chord symbol in the chart carries an
  accidental at all, among eight or more chords (one accidental is no
  evidence: a song in G major can go pages without an F♯; a flat on a
  slash bass counts). Study 6 measured the earlier pooled rule (the
  chart's largest signature against every chord) on 148 saved reads: it
  caught every detectable corrupted read but flagged 4 of 42 clean ones,
  honest sharp-key charts whose chords legitimately carry none; scoping
  to the key in force kept 10 of 10 and flagged 1 of 42, a read that had
  placed a modulation late. The shipped rule keeps the pooled rule's
  no-accidental-anywhere condition on top, which silences that last flag
  (0 of 42 on the same reads, a number the bench did not register; Study
  6b registers the rule as shipped on new pages). The warning names both
  causes, a file that lost its accidentals or a misread.
  `keySignatureSharps` maps majors and minors to their signatures.
- `askAiAboutMix` runs it on a read score (never on the band's own chart,
  which is not a read) and returns the lines as `AiAnswer.warnings`.
- The song page shows them in amber on the AI card, and `askAiWithScore`
  (the check that follows a score upload) no longer applies a doubtful
  answer to the song's settings unasked: it notifies with the first
  warning and leaves the card for the user to judge, "Use these" still a
  click away. A clean read behaves as before.

The read itself is shown and corrected since the same day (next).

## The chart read is stored (2026-10-24)

A score's read lives on its file: `song_file.chart_read` holds the per-measure
summary as the model wrote it or as a member corrected it, and
`chart_read_edited` marks a correction. `scoreForAi` hands both to the song-check
with the file's id; `loadScore` takes a stored read as the chart's text (no model
call, no Redis), still attaching the file when it fits beside the mix, and
otherwise reads the file with `readChartWithAi` and stores the result
(`saveChartRead`, edited false). Redis stays a second-level cache keyed by the
file's URL (`chartCacheKey`). Study 5 asks for the read to be seen before it
anchors a check: `readChartOfFile` (files.remote.ts) returns the stored read, or
reads and stores one (a few per hour; a stored read is free), with the
`chartReadWarnings`; `saveChartReadOfFile` keeps a member's correction (a chart
barmark plays at least one bar of, `barmarkChartPlays`; before 2026-11-03 one
line per measure, `m1 …`), which no model read overwrites; `clearChartReadOfFile`
forgets the read in the row and in Redis, so the next check reads the file again.

On the page: a score tile's ⋯ menu on the Chart tab's notation view has
**What the AI read** (`SongNotationPanel.svelte`, members with the AI at
hand), which opens the read in a floating panel: the lines in an editor,
what looks wrong in amber (`chartReadIssues`, live as you type), the chart
editor's readout under the text (`ChartReadout`, 2026-11-05: the bars the
read plays, its sections and its length at the song's tempo and meter at
0:00, which the song page hands the panel as `chartDefaults`, so a missed
repeat shows as a length that does not match the recording), **Save**
(the correction, saved as the read the song-check uses from then on, marked
"corrected by the band"), **Read again** (clears the stored read, with a
confirmation when it was corrected, and the model reads the file afresh)
and **Check the song** (the page's `askAiWithScore`). The AI card's
warnings carry **Review what the AI read**, which switches to the notation
view and opens the first score's read. Migration 0097 adds the columns.

## The chart read is barmark (2026-11-03)

barmark 0.12.0 can spell everything a score read carries (endings,
directions, rehearsal marks, words on a bar, written bar numbers: barmark
issue 70), so the app's second chart grammar went (barmark integration
audit, item 5). `readChartWithAi` asks the reading model for a barmark
chart (`CHART_READ_SYSTEM`): `# title`, a `Part:` prose line, a
`key: …, time: …, tempo: …` line with only what the score shows, then every
measure once as a cell (`/` keeps the harmony, `%` the repeat sign), so the
bars' written numbers are the score's measure numbers; `|:`/`:|` and `|1`/`|2`
endings; directions, rehearsal letters (`@A`) and quoted words as cells;
`## Name` headings for section names the score prints; a `key:`, `time:` or
`tempo:` line where one changes; `Note:` for an unreadable page. The answer
passes when `parseChart` plays a bar (logged as `parsed: {bars, errors}`),
and the Redis key is `chart2:` so no summary cached before is served.
Kevin's six-page score (the 2026-10-12 note) read into 41 written bars in
23 s with no diagnostic, the key changes, the `"Key: F Major"` text, the
chorus's `|1-3 … :|` / `|4` endings and the rehearsal letters all placed
under the old read's measure numbers.

What follows from one grammar: `barsOfScore` reads a stored read with
`barmarkChartBars`, so a score's read and the band's chart align the same
way, a bar's `section` being its heading, else its rehearsal mark, else a
word `chartSectionName` knows; `saveChartReadOfFile` accepts a text barmark
plays at least one bar of (`utils/barmarkChartPlays.ts`; a line with an
error is left out of play and reported, so a member can save and fix);
`chartStatedValues` reads a barmark chart's `tempo:` and `time:` directives
first (the band's charts too, which the prose reader had not read a
`tempo:` line of), falling back to the prose and `m<n>` readers;
`chartReadWarnings` judges a barmark read through `parseChart`; and the
read editor (`SongNotationPanel`) lists barmark's errors with their line
numbers in amber as the member types (`utils/chartReadIssues.ts`), since
barmark drops a whole bar line for one bad chord while the written numbers
after it hold, which would align short unnoticed. `loadScore` flags a
barmark read (`ScorePart.barmark`) so `CHART_NOTE` describes it to the
listening model as such; a MusicXML summary keeps the `m<n>` form and its
note until barmark's MusicXML translator (item 6).

Reads stored in the old form were to be rewritten by a converter
(`chartReadToBarmark`, `convertChartReads`, `scripts/convert-chart-reads.ts`:
mechanical, and accepting a row only when the new text had no error and
`barmarkChartBars` played the same bars from it as the legacy `chartBars`
from the old; a `D.S.` or `coda` word stayed words, since a direction cell
changes the play order). Its dry run on production the same day found no
read in the old form, as dev and staging had none, so the converter and the
legacy reader were removed the same day (the 148 reads stem-bench Study 6
measured were the bench's own). A read stored in the old form would align no
bars ("no-bars") and the song-check would still take its text through the
`m<n>` branches `musicXmlSummary` keeps alive.

## The chord chart as the AI's chart (2026-10-24)

Study 4 left the song-check switched off for every song without a score,
and most songs here have a markdown chord chart in the Docs panel and no
engraved notation. So the band's own chart is the third thing
`scoreForAi` can hand the model: after the first ready MusicXML and the
first ready notation attachment, the song's `chartMarkdown` when it has
words in it, as `{kind: "chart", markdown, title}`. `loadScore` passes
the first 12 000 characters as the chart text with `chord: true`, and
`CHART_NOTE` then tells the model what it is reading: the band's
sections and the chords of each, one per bar unless it says otherwise,
no key signatures and no bars, so each part's key comes from the chords
it moves through and its place in the recording from following the
sections. The rest is unchanged: tempo and meter survive the answer only
where the chart states them (`chartStatedAnswer` also reads "120 bpm"
and "♩ = 120", the ways a band writes a tempo), the key is never sent,
and the page's `hasScore` is now "has a score or a chart", so Scan
stems, the upload check and the buttons' titles follow. What is not yet
measured: a chord chart has no bars and the model aligns by ear, so the
key-change placement may be looser than the lead sheet's four seconds;
a stem-bench arm with the markdown chart would tell.

## The chart placed by alignment (2026-10-30)

stem-bench Study 12 (FINDINGS.md) showed that a chart rendered as plain
chord pads at its own tempo and aligned to the recording by dynamic
time warping over chroma places every bar in seconds without a model:
95 % of bar starts within a quarter second on synthetic mixes, every
section boundary within half a second, mid-song boundaries on a real
recording within a tenth; the first and last boundaries are the weak
ones (the chart stops describing the intro and the outro's tail), and a
wrong chart's path cost runs 8.6 to 16.3 times the right one's. The app
now does the same in the browser, from the stems the player already
holds, and uses it in two places: the Sections tab's "Place from chart"
and the song-check's key and tempo changes.

- **Bars from the chart** (pure, `utils/barmarkChartBars.ts`, to
  `ChartBar {measure, chords, bpm, meter, key, section}` plus warnings;
  `measure` is the bar's written number, so a repeat plays a bar again
  under its own). Since 2026-11-03 the band's chart and a notation file's
  stored AI read are both barmark and go through it ("The chart read is
  barmark"; the `utils/chartBars.ts` reader of the old `m<n>` summary is
  gone). Before that the stored read (`m<n> key … tempo … |: :| ending <n>: <chords>`) was expanded in
  play order: repeats and first and second endings were followed, D.S.,
  D.C., coda and fine not (a warning each), a measure the read left
  out held its harmony (`chords: []`), tempo and meter marks applied from
  their measure on with the song's own values before the first, and a
  rehearsal mark or a quoted word that names a section
  (`utils/chartSectionName.ts`: Intro, Verse 2, Pre-chorus, Solo, Outro…)
  starts one. The band's chart is **barmark** (the standard that grew
  out of this app's notation: github.com/kevinpeckham/barmark, the
  `barmark` package, docs/barmark-adoption-plan.md): `parseChart` gives
  the bars in play order with sections, replays (a bare `## Name`
  heading replays that section), `x N`, `|: :|`, `%`, directives and
  one-bar meters already expanded, and the adapter maps each bar's slots
  to symbols that divide the bar equally (a `/` hold repeats the symbol
  before it, `N.C.` and `--` are "N.C.", `?` holds with a warning, a
  `_` group plays its first member), takes the tempo and meter from the
  chart's directives else the song's own, writes the key as "D major",
  and turns every barmark diagnostic into a warning line. It returns
  null with no tempo or no bars. barmark is the only parser: the app's
  earlier in-house one (`chordChartBars`) and the fallback to it retired
  on 2026-11-01, once every stored chart had been migrated (the five
  MMKK charts, three by `scripts/migrate-charts-barmark.ts`, since
  removed, and two by hand). The chart's display is the standard's too:
  `@barmark/render` draws it (docs/styling.md).
- **The query** `chartBarsOf` (songs.remote.ts, members): the song's
  score through `scoreForAi`; the chord chart or a notation file's
  stored read gives `{bars, warnings, source: "chart" | "summary", text}`
  (the chart's markdown or the read's text, which the aligner reads);
  otherwise `{bars: null, reason: "none" | "musicxml" | "unread" |
  "no-bars"}`. It never calls the model: "unread" means the song-check
  has not yet read the file.
- **The aligner** (the app's `audio/chartAlignment.ts` until
  2026-11-26, now `@barmark/listen`'s `alignChart`, the same math: "The
  math is `@barmark/listen`'s" below; run in
  `workers/alignChart.worker.ts`; `audio/alignChartInBrowser.ts` mixes
  the player's decoded buffers to mono at the first buffer's rate,
  posts, waits 90 s at most and terminates the worker). The bench's
  math ported: `renderChartPads` sums a sine per chord tone
  (`chordPitchClasses`: root and triad by quality, sevenths,
  sixths, ninths, a slash bass) for each bar's seconds, where a bar is
  the numerator's beats at the bpm and a beat is the meter's bottom
  note, as the song's changes count it everywhere (the bench counted a
  compound meter's dotted beat; a 6/8 song's default tempo would have
  rendered three times too short); `chromagram` folds 55–2200 Hz into
  twelve classes over a Hann window the bench's length in seconds
  (8192 samples at 44.1 or 48 kHz, hop half), L2-normalized;
  `dtwAlign` is cosine-distance DTW with steps (1,1), (1,2), (2,1),
  free start and end in the recording, three cost rows and a byte a
  cell of steps (a ceiling of 150 M cells, about seventeen minutes of
  song), normalized cost and a per-frame step cost. `alignChart` maps
  each bar start through the path and runs the same alignment with the
  reference chroma rotated six classes as the tritone control; a
  four-minute song renders in about a second and aligns in about three.
- **Placements** (`utils/alignedPlacements.ts`, pure, read off the
  app's own bars at the aligned bar starts): a section at
  each bar that begins one (the first snapped to 0 within a quarter
  second), a key or tempo change at each bar whose value differs from
  the bar before, `ratio = controlCost / cost` and `samePiece = ratio >=
  ALIGNMENT_SAME_PIECE_RATIO && median(localCost) <=
  ALIGNMENT_SAME_PIECE_LOCAL_COST` (the app's
  `constants/chartAlignment.ts` until 2026-11-26; now listen's `DEFAULTS`
  and its `Alignment.samePiece`, with the same values). The
  ratio constant is **1.6** since stem-bench Study 14 (2026-10-30): the first
  value, 3, came from synthetic renders where correct charts score 24 to
  49, but on the two real recordings the band's own correct charts
  score 2.04 and 2.53 and another song's chart 1.17 and 1.24, so at 3
  every correct chart read as "not this recording" and everything was
  hedged (the home-field lesson, third appearance: measure on the
  domain production sees). 1.6 is the real-domain midpoint, from two
  songs of one band. The local-cost clause, **0.30**, joined it after
  Study 16 (2026-11-01): with all five charts migrated, one real wrong
  pairing (the Eat All the Clocks recording against the Mop Heart
  chart) scored a ratio of 1.74, over the gate, and only its median
  local cost of 0.323 told it apart; the correct charts sit well under
  0.30. A placement is hedged at the first and last
  sections, in a bar whose local cost is over twice the median (the
  chart stopped matching there) and everywhere when the chart is not
  this recording.
- **The edges, repaired when the chart is this recording** (Study 14's
  arm D). The aligner also reports the recording's first and last
  audible sound (`audibleSpan`: the RMS of 50 ms windows against
  `ALIGNMENT_SOUND_FLOOR`, 2 % of the loudest window's, about 34 dB
  under the peak). When `samePiece`, FIRST-ONSET puts a first section
  that begins at the chart's first bar at the first sound (the bench:
  7.15 s → 0.00 and 2.41 → 0.00 on the two real intros), and
  LAST-SOUND puts the last section at the last sound minus the chart's
  length for that section (`utils/chartBarSeconds.ts`, one copy for the
  renderer and the rule; the bench: a 9.11 s outro miss → 0.03 s), never
  within a bar of the section before. Both stay hedged, and both are
  off when the chart is not this recording, because LAST-SOUND inherits
  the chart's outro length (it would have worsened the song whose chart
  guessed it wrong). Key and tempo changes are not moved by either.
- **On the page.** "Place from chart" beside "Detect" on the Sections
  tab (`utils/sectionsFromPlacements.ts` turns the placements into the
  same answer shape Detect produces, with a note that names the hedges,
  so the existing offer and confirm apply; a song without sections saves
  at once). The song-check runs the alignment after the model answers
  and, when the chart is the recording, replaces the model's key and
  tempo placements with the aligned ones
  (`utils/placeAnswerByAlignment.ts`); a chart that does not fit keeps
  the model's placement and says so. `utils/alignmentReason.ts` is the
  sentence for each reason the chart gave no bars. Nothing here calls
  the model or counts against the AI limit.
- **Not done.** MusicXML (its summary is the same form, but
  `scoreForAi` returns the file; a later pass can read it through the
  same parser), three or more endings, D.S. and coda jumps, a tempo map
  from the alignment itself (the bench's candidates memo), and the
  LAST-SOUND ring-out refinement (a tail section still lands within
  about 1.7 s). Study 14 also confirmed the two
  parsers reproduce the bench's transcriptions bar for bar (76/76,
  86/86) and the summary form to its spec, so the bench can feed them.

## The detected chords checked (2026-10-30)

stem-bench Study 13 measured the chord path on a real recording for
the first time: Basic Pitch and the template matcher, 95.8 % on the
synthetic bench, read 38 % of Letter Lands' bars right against the
chart, the transcription of real timbres (sustained synths, guitar
voicings) being the limit, not the matcher. One text-only pass by the
draft model over the key, each bar's detected chord and its transcribed
note line lifted that to 54 % with twelve fixes and no breaks, for
about a cent a song. Both findings shipped.

- **The pass** (`reconcileChordsWithAi` in server/aiDetect.ts): the
  bench's registered system prompt verbatim (a careful copyist corrects
  the detector only where the notes clearly support it, N.C. for a
  silent bar, plain symbols, JSON `{"chords": [...]}` one entry a bar),
  the same model and adaptive low-effort thinking as the chart draft, a
  16 000-token output cap (every 4 000-token pilot truncated: the model
  narrates before the JSON), logged to `ai_request` as
  `chord-reconcile`. The answer is parsed by
  `utils/parseReconciledChords.ts` (the first `{…}`, a string array of
  exactly the bar count, each symbol trimmed to 12 characters); anything
  else keeps the detector's chords. Remote `reconcileChords` (the draft's
  gates; its own limit of ten an hour) takes the segments and the note
  lines the page already holds, `utils/barChordsOfSegments.ts` lays the
  segments out one chord a bar, and `utils/reconciledSegments.ts` turns
  the answer back into runs with the matcher's confidence per bar and a
  count of bars changed.
- **On the page.** "Detect chords" runs the pass as its last step when
  the AI is configured ("Checking the chords with AI…", cancelable); the
  card then says how many bars the AI corrected from the notes instead
  of the matcher's average confidence, and the draft that follows gets
  the corrected chords as its hints. A failed pass, or one whose answer does not parse, shows
  the detector's chords as before, without a word.
- **The hedge.** The card carries one line, "A rough read: on a real
  recording about half the bars come out right, so check these against
  your ears before you draft or save", and the button's title says the
  same in short. The honest ceiling is the transcription: the next
  investment, if chord drafts matter, is a transcriber that holds up on
  real timbres, not more model.

## The chord model (2026-11-06)

"Detect chords" reads a song's chords from its original mix with ChordMini
first, and from the transcribed stems only when the song has no mix yet.
ChordMini (ptnghia-j/ChordMini, MIT) is a 170-class chord transformer
(ChordNet 2E1D, 24 roots × 7 qualities plus "N" and "X"); stem-bench Study 17
measured it on the band's recordings at 59 of 76 bars right against 29 for
the notes path (44 after the AI check), and found the AI check _breaks_ its
bars (16 right ones), so the check runs only on the notes path.

**On the server, as a job.** `src/lib/server/chords.ts` is the `chords` job
kind (`POST /api/jobs`, like the notes): run by the rendition job after the
mixes it renders (`renderStems`, before the notes), by the `mix` runner after
a mix rendered again, and as a backstop from the song page and the project
page when a member's visit finds chords missing or behind the mix
(`songWantsChords`, `songsWantingChords`: the same rules as the job minus
the claim). The songs nobody opens are caught up from /admin/playback,
"Chord model": a count and a button that posts a batch of forty
(`readMissingChords`, `songsWantingChordsAdmin`). The job claims the song row
(`chords_started_at`, a claim older than `CHORDS_STALE_MS` is taken over),
downloads the mix, decodes it with ffmpeg to float32 mono at 22050 Hz
(`-ac 1`, the arithmetic mean of the channels, which is how the bench's
runner decoded and what the model was trained on), computes the features,
runs the model, and stores run-length frames on the row (`chords_json`,
keyed by the mix's `chords_key`). A song or project marked "no AI" is skipped.

**The features are librosa's CQT, baked.** The reference pipeline is librosa
0.11's `cqt(hop 2048, fmin C1, 144 bins, 24 per octave, norm 1, sparsity
0.01, hann, scale)`, then `log(|CQT| + 1e-6)`. Rather than port librosa,
`src/lib/server/chordmini/cqt-plan.json` holds what its CQT computes: one
early halving of the signal, then six octaves (top first), each an STFT of
512 at that octave's hop with the sparse complex kernel rows for its 24
bins, scale factors folded in. `src/lib/utils/chordminiCqt.ts` evaluates the
plan: a 255-tap Kaiser half-band FIR (`kaiserHalfBand.ts`, `decimateHalf.ts`,
×√2 as librosa's `scale=True`) stands in for librosa's soxr resampler, and
agrees with it on 100 % of chord frames on two real songs. The baked plan
reproduces librosa to 3e-5 on a synthetic signal.
`src/lib/utils/chordminiCqt.fixture.json` is the Python pipeline's answer on
a clip the test regenerates, so the port is checked against the reference
in CI.

**The model runs in a child process** (`src/lib/server/chordmini/infer.ts`,
the notes job's pattern): the ONNX export from Hugging Face
`musetric/chordmini-onnx` (MIT; 17 MB, its SHA-256 pinned in `model.json`,
which carries the bytes as base64 so Vercel's tracer packs it) under
onnxruntime-web's wasm backend, one thread, 16 windows of 108 frames per
run, about two seconds for a four-minute song. The logits are smoothed over
nine frames within each window and argmax'd (`chordminiSmooth.ts`, the
reference's rule), run-length encoded (`chordminiRunsOf.ts`) and spelled as
barmark slots by `harteToBarmark` (`C:min7` → `Cm7`, `C:hdim7` → `Cm7(b5)`,
`N` → `N.C.`, `X` → `?`; until 2026-11-07 the bench's lossy table,
`chart-symbols.json`, see "The chart built from the detections").

**On the page**, `SongChordDraft` asks `songChords` first: stored chords
become one chord per bar by majority vote over each bar's frames
(`chordminiBarChords.ts`, Study 17's registered read), in the shape
`chordsPerBar` returns, so the card, the AI draft and the chart flow are
unchanged. While the mix exists but the model has not read it, the page
waits for the job (polling the query) before falling back to the notes
path. The card says which read it shows (`chordSource`).

**What the model cannot say**: it names roots and plain qualities (major,
minor, 7ths, dim, aug, sus) at the model's resolution, never power chords
or inversions; stem-bench grades it root-level. Study 19's brief
(docs/bench-brief-chordmini-2026-11-06.md) asks the bench to gate the port.
Study 20 (docs/bench-brief-chord-colors-2026-11-07.md, "Result") tried
to color the model's roots from the bar's transcribed notes (power, sus,
slash, a major/minor flip) and every gate failed: on real recordings the
note profiles carry a third or a fourth the guitars never played, so the
colors are unreachable from the notes, and the recoloring cost credited
roots. The model's reading ships uncolored; the hedge on the card stays. Study 20b (the bench, same day) took Study 20's one asset, the power-chord rule alone, to two held-out songs: perfect on dense in-vocabulary power bars, 0 % on a sparse 3/4 arrangement where a played third never reaches the transcription, so it is not shipped either (FINDINGS.md).

**The admin batch's progress** (/admin/playback, 2026-11-07): the posted
batch's ids come back from `readMissingChords`, and `ChordReadProgress`
polls `chordReadStates` every three seconds, each song waiting (no fresh
claim), reading (`chordsStartedAt` within `CHORDS_STALE_MS`) or done
(`chordsKey` is the mix's key), as `chordReadState` reads the columns; a
song seen reading and then waiting again is shown as "did not read" (the
job released its claim). The job reports nothing finer than claim and
done, so a song's bar is empty, pulsing or full.

## The key from the chords (2026-11-30)

A song's key is read twice. At upload the stems' pitch content gives one
at once ("Several keys": chroma against the Krumhansl-Kessler profiles),
because the page needs a key before anything else is ready. That read
cannot tell a key from its fifth when a part rests on the fifth (FINDINGS.md,
"A part that sits on the fifth reads as the fifth's key": the report this
came from), and it leans to a key's relative. The chord model's runs do
not have that weakness, so once the chords job has stored them it reads
the key from them and corrects the first read. Kevin's decision,
2026-11-30: the rule and the model both on dev, the bench studying the
same code in parallel.

**The rule** is barmark's since 2026-12-02 (`keyFromLabels`, barmark
0.29; issue #26): barmark ported the rule this app wrote, and
`utils/keyFromChords.ts` is now the call and the spelling of its answer,
so a measured improvement to the rule lands in one place. Before the
swap, 400 seeded runs gave the same keys and the same margins from the
app's copy and from barmark's. Each ten-second window scores the 24 keys
by the chord time whose triad lies in the key's scale: 1 a second, the
tonic triad half as much again, a minor key taking its major V as well.
Sevenths and sixths count by their triad, a chord with no third (a
suspended chord; `C:5`, which the app's copy read as major and the chord
model never writes) by its root and fifth, N and X not at all. The best
path through the windows with a cost of one window's worth per change
(against the stems' 0.35 of a correlation) gives the keys, each from
where it begins. barmark spells a key with the fewest accidentals (D♭
major, G♯ minor); `keyName` names it by pitch class as the stems'
detector does (C♯ major, A♭ minor), so a stored read and a new one are
spelled alike. `CHORDS_KEY_SURE` is barmark's `KEY_SURE` (a test holds
them equal). barmark's read also carries `home`, one key for the whole
song, and a margin and runner-up for each key; the app does not use them
yet. `margin` is the least certain key's lead over
the next key as a share of the chord time. A key and its relative hold
the same chords, so that lead is half the difference of the time spent on
their tonic chords: on I, IV, V and vi held alike it is 0.

**The model, where the rule is unsure** (`server/chordsKey.ts`,
`readChordsKey`). At a margin of `CHORDS_KEY_SURE` (0.1) or more the rule
is taken at its word. Under it the cheap text model
(`keyFromChordsWithAi`, `google/gemini-3-flash`, logged as
`key-from-chords` with no user when the job asks) reads the same chords
as a list (`keyFromChordsMessage`: start, symbol, seconds held) under
`KEY_FROM_CHORDS_SYSTEM` and answers keys with their starts
(`parseChordsKeyAnswer`). The rule's answer is not sent: a handed key is
echoed (Study 4). With no model at hand, or an answer that failed or did
not parse, the read is the rule's best guess and not `sure`.

**What it replaces.** The read is kept on the song (`song.key_chords`:
the mix it is for, the rule's keys and margin, the model's answer, the
keys to use). It takes the place of the song's key rows only while they
are still the ones the app set itself: `song.key_set` records the key rows
an unattended detection saved (`saveChanges` and `fillChanges` with
`fromStems`, from the upload and from a first scan), and
`changesWithChordsKey` replaces only when the song's key rows still equal
them, the read is sure, and it differs. A typed key, an edited one, an
added key change: the song's rows no longer equal `key_set` and the key
is the member's. A song whose key the app never recorded setting (every
song from before this, and one whose settings were typed) is left alone.
The write is conditional on the changes the decision was made against
(`replaceSongKey`), so an edit made while the model answered wins. Tempo
and time signature are never touched. An alternate arrangement's own
settings are never marked or replaced: the chords are read from Main's
mix. A song or project marked "no AI" has no chords and so keeps the
stems' key.

**Scan stems** asks for the same read (`chordsKey`, a command:
`chordsKeyFor` returns the stored read for the current mix, or reads now
as the member and stores it, for songs read before this existed) and
uses its keys in place of the stems' when it is sure; the card says "The
chords suggest" or "the key from the chords". A Replace from the card is
the member's choice and is not marked as the app's own.

**Measured so far**, before the bench's study: on the stored runs of dev's
songs with typed keys the rule names Mop Heart's A and its B from 100 s,
Eat All the Clocks, Letter Lands and Peaceful Dreams, and the reporter's
song as E major (margin 0.20) where the stems said B major; on Interbellum
it adds a change to A minor at 80 s that nobody typed. End to end on dev: a
synthesized guitar in C with a voice resting on G uploaded as two stems
was saved as G at upload and became C twenty seconds later (the rule,
margin 0.10); a I-IV-V-vi song in F tied the rule (D minor, margin 0.006)
and the model answered F major in 6.7 s, which Scan stems offered. The
rule's constants (the tonic's half, the change cost, 0.1) are first
choices, not fitted.

**stem-bench Study 53** (2026-11-30, the rule as first committed,
dab2b7eb; 97 recordings with typed keys and 32 synthesized). Opening
key right: the rule on 47 of 49 songs against the stems' detector's 41
(91 of 97 against 69 over all typed items), and on all four synthesized
voice-on-the-fifth songs, where the detector named the fifth's key
every time. The 0.1 margin stands: 32 of 33 songs at or above it are
right. False key changes on a song in one key: 0.064 a song against the
detector's 0.319. The model did not earn its place in the pilot: where
the rule was unsure it was right on 44 of 48 against the rule's 43,
and on the songs the rule-then-model combination scored 46 against the
rule's 47, at about 19 s and a third of a cent a song. Two faults of
the rule the study names, neither fixed yet: a dead tie between two
keys is broken by the key's position in the list (C major first), not
by anything in the music; and a first ten-second window that reads
another key becomes the song's opening key (a D minor song with a D
major intro was saved as D major, with a high margin). The model call
stays as shipped until Kevin decides on the matrix (not run).

## The chart as a score

Since 2026-11-10 the song's own chart is drawn by `@barmark/score`
(`renderScoreChartHtml`, `src/lib/server/chartHtml.ts`): the same grid
`@barmark/render` drew, with a Grid / Score switch, in one declarative
shadow root, so the grid shows before any script runs. `ChartHtml.svelte`
imports the element module after its re-parse (the switch is inert until
the element upgrades; the import registers the element without loading
Verovio), and Score engraves the chart with Verovio in the package's own
Web Worker on the first switch, one worker a page: the chart exported to
MusicXML by `@barmark/musicxml` and laid out as a lead sheet. The app's
own Verovio worker (`workers/notation.worker.ts`) still draws uploaded
score files; the two engines are the same version and load separately.
Every other chart the app draws (drafts, history revisions, a score's
read, the set-list show page) stays the plain grid of `renderChartHtml`.
A chart too large to engrave (`MAX_SCORE_COST`, `MAX_XML_LENGTH`) is
refused by the package with "The score couldn't be drawn", not attempted;
the app's own MusicXML export passes `MUSICXML_MAX_LENGTH` for the same
reason.

Because that export refuses a chart with any parse error and the element
shows only the bare note, `songView` runs `chartScoreRefusal` (the same
export, the package's wording) and the Chart tab names the line; and a
chart whose source is a PDF or image still among the song's files is
drawn as the plain grid with `ChartScoreFile.svelte`'s own Grid / Score
switch, whose Score shows the file's pages and is the view it opens on,
since that file is the band's approved chart and an engraving of the read
would only double it.

Since 2026-11-13 the Grid / Score choice is the app's own:
`ChartViewSwitch.svelte` in the chart toolbar (`SongDocsToolbar`, and
`SongDocsDemoChartTools` on the home page's demo), beside the spelling
and key menus, a two-way group like the toolbar's others. The view is
`SongDocs.chartView` (the demo keeps its own); `SongDocPanel` hands it to
`ChartHtml` as `view`, which sets it on the element as its `view`
attribute once drawn and on every change, and adds a stylesheet to its
open shadow root's `adoptedStyleSheets` that hides the element's own
switch and puts its loading and "couldn't be drawn" notes on the look's
paper (they take the ink's color, navy since the paper chart, and sat
dark on the page); the element never writes that list and replaces only
its grid pane on a redraw, so the sheet stays. The element's `viewchange` (bubbles,
composed) comes back through `onviewchange`, so the toggle follows the
element's own return to the grid when a score fails. A chart read from a
file (`ChartScoreFile`) takes the same view, its own switch gone, and
`SongDocs` still starts on Score when the song has such a file
(`hasScoreFile`). The demo's panel is a container: its document tabs give
way to the picker below 672 px so the row fits beside the chart tools,
and at phone width the toggle hides (the grid stays).

The same day the Chart panel was redesigned around the one chart: the
Chords / Engraving split is gone, and uploaded scores (MusicXML in
`song_notation`, PDFs and images marked as notation in `song_pdf`) are
sources for the chart, listed in a Scores section at the top of the
Attachments panel with Use as chart, which always lands on the draft card.
The chart remembers its source in `song.chart_source` (`ChartSourceSchema`:
the file's kind, id and name, or the stems, with the time of the save);
`saveSongDoc` sets it with a sourced save and clears it when the chart text
changes without one, so a hand-edited chart is the band's own again.

## Charts and barmark releases

While barmark is 0.x, a minor release may change the grammar, and two of
them have made a chart that parsed clean read differently: 0.20.0 made a
`Coda` with no bar after it an error (it used to play nothing after `To
Coda`, silently) and changed a replay's `->` to cut the bar as written
rather than the last bar played. A stored chart is the band's, so before
a release bumps `barmark`, `bun run db:chart-check` reads every barmark
text on a stage with the installed version, read-only (each song's chord
chart, each score's stored read and each idea's chart), and lists the
ones with an error or a warning (`APP_ENV=preview` for staging; production from
Kevin's machine, like `db:status`). The packages pin each other exactly
(`@barmark/render`, `@barmark/musicxml`, `@barmark/sync` and
`@barmark/midi` each require the barmark minor they were tested with,
since a caret range would not reach a minor), so they are bumped
together, with exact pins in package.json.

### The render 0.26 bump (2026-12-07)

`@barmark/render` 0.26.1 alone (0.25.0 before; Kevin noticed the app
was behind). No other barmark package moved, the parser is the same
(barmark 0.29.1), and the lockfile still holds one copy of it. The app
passes no new option. What changed for the app:

- **Every line of a wrapped row starts with its own bar number**
  (render 0.26.0). On a phone, or in a narrow chart column, a row of
  four bars breaks into two lines of two, and the second line had no
  number: the count down the gutter skipped (2, 6, 10 with a line
  between each). Now each line shows the number of its first bar (2, 4,
  6, 8), in the same gutter and type. With the Bar numbers menu on As
  played, each line shows its bar's played numbers (`29 · 33`, then
  `30 · 34`). A wrapped system repeats its part labels on every line
  too.
- **A plain row wraps evenly** in place of flex wrapping: four bars on
  two lines are 2 + 2, eight on three are 3, 3, 2, and every line ends
  with a bar line.
- **Played numbers take room on a phone.** The gutter is as wide as the
  widest number any line can show, so on a 390 px phone a row played
  twice (`29 · 33`) leaves room for one bar a line, and a row played
  three times (`23 · 25 · 27`) puts its numbers on a line of their own
  above its bars. Seen on dev's "Eat All the Clocks"; written numbers
  keep two bars a line there.
- **A repeat start keeps its double bar line where its section wraps**
  (0.26.1).
- A chart wide enough not to wrap is drawn as before but for new
  attributes on its rows and bars (`--bm-b`, `--bm-i` and the like).

### The render 0.25 bump (2026-12-03)

`@barmark/render` 0.25.0 with `@barmark/score` 0.12.0,
`@barmark/musicxml` 0.11.0, barmark 0.29.1, `@barmark/listen` 0.2.6,
`@barmark/sync` 0.4.6, `@barmark/midi` 0.4.4 and `@barmark/fretboard`
0.1.5 (the heads-up on issue #27, 2026-12-02). `db:chart-check` read
dev's charts the same before and after; one copy of `barmark` in the
lockfile; the engraver is unchanged (0.1.2), so `static/engraver` is
too. What changed for the app:

- **A system too wide for its box wraps as a whole** (render 0.25,
  Kevin's ask of barmark): a chart with several parts breaks every
  part's line at the same bar, one part under another, where since
  0.23.1 the system scrolled sideways inside the chart. The app passes
  no `wrap` option, so it takes the default. Seen in a song's Chart tab
  with a twelve-bar system of two parts: four bars a line in the narrow
  column beside the player, six at tablet width, labels and the bar
  number on the first line only. A chart with no system is drawn byte
  for byte as before. Systems carry inline custom properties
  (`style="--bm-i:3"`); the page's policy already allows inline styles
  (`style-src 'unsafe-inline'` in `vite.config.ts`), as the charts' own
  `<style>` elements need.
- **Chord notes** (render 0.24's `chordNotes`, score 0.12's
  `chord-notes`): a chord's notes on hover and a bar's on focus or tap.
  Opt-in, about 1.2 kB in the element. Left off with the bump; on since
  v0.291.0 (Kevin, 2026-12-04: "let's also enable chords on hover in
  charts"): `chordNotes: true` in both of `chartHtml.ts`'s renderers, so
  every chart the server draws carries the attribute and keeps the notes
  when its element draws again, and `chord-notes` on the editor's
  preview. Each bar that holds a chord is a tab stop; nothing prints.
- **MusicXML** (0.11): text lines are written once, in the top part; an
  import keeps its `part:` lines when the file has two or more parts,
  and a keyboard written on one line is one staff. A chart made from a
  score with several parts therefore keeps them.
- The rest are README and homepage changes.

### The 0.29 bump (2026-12-02)

barmark 0.29.0, `@barmark/render` 0.23.1, `@barmark/score` 0.11.0,
`@barmark/musicxml` 0.10.0, `@barmark/listen` 0.2.5, `@barmark/sync`
0.4.5 and `@barmark/midi` 0.4.3 (issues #26 and #27). `db:chart-check`
read dev's charts the same before and after, and staging's clean. Since
2026-11-30 each library takes any `barmark` 0.x from a floor, where it
pinned one minor. `@barmark/fretboard`, which render brings in, was held
at 0.1.3 by the lockfile with a `barmark` 0.26 of its own: `bun update
@barmark/fretboard` moved it to 0.1.4 and left one copy of `barmark`.
What changed for the app:

- **The key rule is barmark's** ("The key from the chords" above).
- **A replayed section goes on from the count** (render 0.23, Kevin's
  decision of 2026-11-30). A heading with no bars under it plays its
  section again, and the grid draws that section's rows again. They
  showed the numbers the section was written with, so the numbers down
  the page repeated; now they count on, and every section after counts
  them too (dev's "Eat All the Clocks" reads 1, 2, 6, 10, 12, 16, 20,
  24, 26, 30, 34 where it read …20, 10, 12, 12, 24). A repeat still
  counts its bars once, a chart with no replayed section is numbered as
  before, and played numbers are unchanged. The engraved Score prints
  the same numbers (score 0.11).
- **The app's own bar numbers follow** (`writtenBarsOf`; the transport's
  half reversed 2026-12-07, "Written or played bar numbers" below; the
  draft's line still does): the transport's
  bar readout and a draft's "section @ bar" show a chart's number by
  play position, to match the chart beside them. That number is now the
  bar's `written` plus the `pageShift` of the heading its pass plays
  under (`parse.lines`, grammar A.7), which is what the grid draws. On
  that chart the app's numbers reach 34 with the grid; `written` stops
  at 24. `PlayedBar.written` itself is unchanged, and the places that
  use it to tell written bars apart (`chartReadWarnings`,
  `reflowChartRows`, `barmarkChartBars`) still do.
- **The menu still says "As written"**: its tip now says a replayed
  section counts again. Kevin kept the label (2026-12-02): it is still
  true of every chart without a replayed section, and "As played" is the
  other thing.

### The 0.26 bump (2026-11-30)

barmark 0.26.0, `@barmark/render` 0.22.1, `@barmark/score` 0.10.1,
`@barmark/listen` 0.2.3, `@barmark/sync` 0.4.4, `@barmark/musicxml`
0.9.4, `@barmark/midi` 0.4.1 and `@barmark/engraver` 0.1.2.
`db:chart-check` read dev's charts the same before and after (no
errors). What changed for the app:

- **Played bar numbers** (render 0.22; issue #23): the grid can number
  its rows in play order, which the song page's Bar numbers menu offers
  (below, "Written or played bar numbers").
- **Bar-number fixes the app gets for nothing**: a bar after a jump
  inside its row drew an earlier bar's chord (render 0.22.0); a later row
  whose first bar no pass plays could be numbered off (0.22.1); and the
  engraved score's measure numbers are now the grid's written numbers
  after a replayed section, where they counted on (score 0.10.0).
- **The parser no longer takes quadratic time** on empty headings,
  sections after a Coda and lines that play nothing (0.25.1). No chart
  reads differently. 0.26.0 adds `firstWritten` to each bar line, which
  render and score read; the app does not read it itself.
- **The engraver is 0.1.2**, so `static/engraver/` was recopied
  (`bun run engraver`): the module's banner and digest changed, the
  `.wasm` did not. Since score 0.9 the element's own fallback copy is
  this lighter build too (stock Verovio after it), and the package asks
  for `worker: { format: "es" }`, which vite.config.ts already sets.
- **The dev server needs a restart after a barmark bump**: it keeps the
  packages it loaded for server rendering, so the chart was still drawn
  with the old engraver's address (a 404, then the fallback) until
  `stem-shovel-dev` was restarted.
- **listen, sync, musicxml and midi** only raise their barmark
  requirement.

#### Written or played bar numbers

The chart's toolbar on the song page has a Bar numbers menu
(`BarNumbersChoice`, `src/lib/state/barNumbers.svelte.ts`): **As
written** (the bars counted down the page, what a printed chart and a
band use. A repeat's bars count once; since render 0.23 a
section played again by its heading alone is drawn again and counted
again, "The 0.29 bump" above) or **As played** (repeats, endings and jumps
counted out). Played is for lining the chart up with the player beside
it, which counts bars from the recording's own bar grid: where the two
disagree, the chart does not reflect the arrangement. The choice is this
browser's (`stemshovel.song.bar-numbers`), like the spelling.

- **As played is where a browser starts** (Kevin, 2026-12-07; written
  until then): a browser that has never chosen sees the played count,
  and a saved choice still wins.
- The song page's server draws played numbers, so the default needs no
  redraw: `songView`'s `barNumbers: "played"` (the song page's loader
  passes it; the home page's demo does not) and the save's answer
  (`saveSharedDoc`) reach the renderer through `chartHtml.ts`. A chart
  drawn on the server is drawn in one mode, written on its element
  (`bar-numbers="played"`), and changing between the two needs the
  chart's text: `ChartHtml` compares the mode asked for with the one
  drawn (`utils/drawnBarNumbers`) and, only where they differ, sets or
  removes the attribute and hands the element the text, the road
  numerals and the Key menu already take. So a browser that chose
  written sees the played chart for a moment on load, as one that chose
  played used to see the written one. The editor's preview
  (`ChartPreview`) carries the attribute too.
- **The transport counts the cursor's position, whatever the menu says**
  (Kevin, 2026-12-07: "the transport should only ever reflect the cursor
  position in terms of count and not adapt based on settings of the
  chart"). Its readout, a bar typed as a position and a comment's "at
  5 | 1" are play positions on every song. Until then a song that
  followed its chart's timing map read the chart's written numbers
  there (`BarGrid.written`, issue #16; removed), so after a repeat the
  transport said bar 1 again. Played numbers are the same count, so the
  default chart and the transport agree; As written is the chart's own
  numbering and is not expected to. One thing the chart still decides:
  where it opens with a pickup, bar 1 is the first full bar and the
  pickup is bar 0 (`barGridOfTiming` starts the grid at the map's second
  entry), as the transport counts anything before bar 1 and as the grid
  numbers it in both modes. The pickup holds the beats the chart writes
  for it, its share of the bar after it (`[1/4]` into 4/4 is one beat, so
  it reads "0 | 4"), and a lead-in before it counts back at that tempo.
  Until 2026-12-07 it was given a full bar's beats over its short span:
  the beats raced through it, and three seconds of count-in before a
  one-beat pickup read bar -6 at 0:00 instead of -1. Found by the first
  look at a pickup chart on a timing-map song in a browser (a dev song
  given a pickup and a fitting map for the test, then restored); the bar
  numbers from bar 1 on agreed with the chart before and after. A bar
  later in the chart that the chart writes a length of its own for
  (`[2/4]` in 4/4; the parser gives such a bar both its `meter` and the
  `time` in force) holds that share of the song's beats as well, each
  time it is played, since 2026-12-09: the grid gets a meter of its
  beats from its start to the next bar's, then the song's again. Before,
  it took a full bar's beats over its short span: its bar line was right
  and its beats read fast ("14 | 4" at the end of a two-beat bar). Only
  where the share is a whole number of the song's beats (half a 4/4 bar
  under a song set to 3/4 is a beat and a half: it keeps the full bar's);
  a time signature the chart changes for good (`time:`) is still the
  song's meter changes' to say. Seen in a browser the same way: a dev
  song given a `[2/4]` bar and a fitting map, read at seventeen
  positions on the old code and the new, then restored.
- The engraved Score always prints written numbers, so the menu shows
  only with a grid (the read view's Grid, or the editor's preview).
- A row played more than once shows each pass (`1 · 5`, `9 … 37` for four
  or more); after an open repeat (`x ...`) the numbers are approximate
  (`~11`). A pickup is bar 0 in played numbers.
- Not on the set-list show page, the home page's demo, drafts or history:
  none sits beside a player's bar count.

### The 0.25 bump (2026-11-26)

barmark 0.25.0, `@barmark/render` 0.21.1, `@barmark/score` 0.8.0,
`@barmark/sync` 0.4.3, `@barmark/musicxml` 0.9.3 and `@barmark/midi`
0.4.0, two barmark minors on from 0.23.1, with `@barmark/listen` 0.2.2
added (below, "The tracker's bars", and "The math is
`@barmark/listen`'s"). `db:chart-check` read every chart on dev and
staging clean with 0.25.0 before the bump landed. What changed for the
app:

- **More chords read** (0.24, 0.25): the flat sixth (`F#m(b6)`), `add`
  before any tone (`Cadd13`), `Δ9` and `Δ13`, `Maj` and `ma` before 9 and
  13, the delta after a minor, and the triangle signs. No chord that read
  before changes meaning, with one exception, a misreading fixed: a bare
  `add9` followed by an alteration (`Cadd9b13`) read as a chord on
  another root and is now an error with a suggestion (`C(9,b13)`).
  `repairChordSpellings` applies the suggestion like any other.
- **A chord model's `b6` label builds `(b6)`**, where it built `(b13)`
  (`harteToBarmark`, so the chords job's runs and the draft built from
  them): the same notes under the name the model gave.
- **"Chart from MIDI" writes a single line of notes as its notes**
  (`@barmark/midi` 0.4): a file that is one bass line or one melody comes
  in with every attack, pitch and octave, where the chord reading turned
  it into holds and `N.C.`. `chartFromMidi` keeps the package's default
  (`notes: true`); every other file imports as it did.
- **`@barmark/render` now depends on `@barmark/fretboard`** (the chord
  diagrams of 0.20). The app bundles it; nothing draws diagrams yet.
- **Not taken up, available:** guitar chord diagrams
  (`chordDiagrams: "guitar"`), a grid without the melody line
  (`melody: false`) and a score element without its own switch
  (`switch: false`). The engraver is unchanged (`@barmark/engraver`
  0.1.1), so `static/engraver/` was not recopied.
- **Still spliced:** `renderScoreHtml` has no options for the engraver's
  three attributes (our ask on issue #16), so `renderScoreChartHtml`
  still writes them into the opening tag.

### The 0.23 bump and what it retired (2026-11-11)

barmark 0.23.1, `@barmark/render` 0.19.0, `@barmark/score` 0.5.0,
`@barmark/sync` 0.4.1, `@barmark/musicxml` 0.9.0 and `@barmark/midi`
0.3.2, released on 2026-11-10 against the asks on GitHub issue #16;
`db:chart-check` read every chart on dev and staging clean before the
bump landed. Three grammar changes and what they retired in the app:

- **An unreadable chord keeps its bar** as unknown harmony (`check` still
  reports the error). A line with a structural error (a `:|` with no
  `|:`, a fused rehearsal mark) is still left out. So `barmarkChartPlays`
  is true for `| Xq7 |`, `barmarkChartBars` keeps the bar with no chord
  and the error as a warning line, the AI read's log counts the bar, and
  `reflowChartRows` reflows such a line with the rest; the PDF already
  drew an unknown slot.
- **Stacked spellings read with a warning and a `suggestion`**
  (`D6(omit5add9)` → `D6(omit5,add9)`, `Gadd9omit3` → `Gadd9(omit3)`);
  the altered fifth stays an error with a suggestion (`F#b5(omit3)` →
  `F#(b5,omit3)`); `Gb5(omit3)` and `G#5(omit3)` get none (each could be
  a power chord). `repairChordSpellings` now applies barmark's own
  `suggestion` to the token it names, errors and warnings alike, and
  guesses nothing; a suggestion that rewrites a cell (a rehearsal mark
  with words, barmark 0.23.1's ask 7) is not a spelling and is left to
  `repairRehearsalCells`.
- **An ending before the last continues across lines until its `:|`**
  (`|1 G | A | B | C |` then `| D :|`). `reflowChartRows` dropped its
  ending skip: a run that opens with an ending reflows when it closes
  with `:|`, while the last ending (closing `|`) stays as written, since
  a plain row after it is not its continuation.

Retired outright:

- `chartRehearsalLetters` and its three call sites: `@barmark/render`
  0.19 draws no automatic letters once any bar carries its own mark, so
  `renderChartHtml`, `renderScoreChartHtml`, `chartToPdf` and
  `ChartPreview.svelte` pass `rehearsalLetters: true` plainly.
- `chartScoreRefusal`, `songView`'s `chartScoreNote` and the Docs panel's
  note: `@barmark/score` 0.4 fires `scoreerror` (bubbles, composed,
  `detail.reason`) when the score cannot be drawn, after it shows the
  grid again; `ChartHtml.svelte` listens on its wrapper (`onscoreerror`,
  declared for svelte/elements in src/app.d.ts) and shows the reason as
  an error notification with the way out.

Kept, as the table said: `repairRehearsalCells`, `repairLeadingHolds`,
`repairRepeatLines` (stored reads from before the prompt fixes still
need them; the fused-mark lenient read is on barmark's list only if real
examples keep arriving) and `tempoUnitLabels`.

New with the bump:

- **The engraver.** `renderScoreChartHtml` writes `verovio-url`,
  `verovio-integrity` and `verovio-wasm-integrity` on the `<barmark-score>`
  opening tag: `@barmark/engraver` (0.1.1 then, 0.1.2 since the 0.26 bump), barmark's build of the same
  Verovio 6.4.1 at about 3 MB where stock is about 7 MB, served from our
  own origin at `/engraver/<version>/` (`static/engraver/`, the copy
  `bun run engraver` makes from the dev dependency and commits, the way
  `static/basic-pitch` ships its model), with the SRI digests
  `@barmark/score` publishes for the version it expects: the worker checks
  both files against them and falls back to the package's own copy on a
  mismatch (a console warning names the reason), and a test in
  `chartHtml.test.ts` hashes the committed copy against the same
  constants, so a bump without the rerun fails the suite. Self-hosted
  rather than from jsDelivr (where the package's constants point) so a
  reader's score depends on no third party at run time: the page's CSP
  did not require it (the worker is a same-origin module worker with no
  CSP of its own; FINDINGS "A same-origin module worker…"). With
  `worker: { format: "es" }` (vite.config.ts) the stock engine is a chunk
  the score worker imports only on that fallback, not 7 MB inlined into a
  worker every reader downloads; the built score worker went from 8.5 MB
  to 210 KB. Verified in the browser on dev: module and `.wasm` 200 from
  our origin, the score drawn, the stock engine never fetched.
  `renderScoreHtml` has no option for these attributes yet (an ask for
  #16).
- **Columns.** `columns: "shared" | "row"` (`"shared"` the default) is a
  per-song setting, `song.chart_columns` (migration 0119,
  `ChartColumnsSchema`): the Chart panel's ⋯ menu offers "Size columns
  per row" to editors, `renderScoreChartHtml`/`renderChartHtml` and the
  set list's show page draw the song's chart with it, and the editor's
  `ChartPreview` carries it as the element's attribute. The PDF already
  sizes a section's bars equally, so it is untouched.

## The chart built from the detections (2026-11-07)

`@barmark/sync` (barmark's companion package, 0.1.0; its design is
`docs/superpowers/specs/2026-11-07-detections-to-chart-design.md` in
kevinpeckham/barmark, its API the package README) replaces the lossy path
from detections to a chart. Until today the page voted one chord per bar,
mapped the model's labels through a table (`chart-symbols.json`, where
`min6` became `m` and `X` became `N.C.`), handed the votes to the AI, and
stored its draft without parsing it; every time was thrown away once the
chart existed.

- **Labels** are spelled by barmark's `harteToBarmark` (`C:min6` → `Cm6`,
  `C:hdim7` → `Cm7(b5)`, `N` → `N.C.`, `X` → `?`): the job writes the
  spelling into `chords_json` (`chord`), and `chordminiBarChords` re-spells
  from the stored `label` on read, so rows stored before today read the new
  way without a re-run. The table is gone.
- **Keys** a detector names reach a change or a prompt through
  `utils/barmarkKey.ts`: `printKey(conventionalKey(keyFromText(v)))`
  ("E♭ major" → `Eb`, "G# major" → `Ab`, "C♯ minor" → `C#m`), the form the
  `key:` line and the SongChangeSchema already use; text barmark cannot
  read passes as written.
- **The draft is built, then refined.** `draftChart` calls
  `chartFromDetections` (`src/lib/server/chartBuild.ts`) with the bar grid
  the page computed (the declared tempo's bar starts; alignment's when a
  later step hands them over), the stored model runs (frames and `frameSec`,
  as they are) or the notes matcher's chords as symbol runs, the key and
  meter at 0:00, the sections and the changes. The builder picks each slot's
  chord by coverage, writes `/` holds and `%`, snaps sections to bars,
  writes key, meter and tempo changes as directive lines, spells chords in
  the key in force, and never throws: problems come back as diagnostics (an
  unusable grid gives an empty chart and a 422). **Tempo units:** barmark
  counts grammar 2.1's beat, the dotted quarter in compound meters, while
  SS stores the bottom-number unit, so a 6/8 song at "120" is barmark
  `tempo: 40`. The draft passes no tempo (the builder derives one from the
  grid, which SS made from the declared tempo, so they agree) and converts
  each tempo change by `value × beatsOf(meter) / meter.n`. The AI then
  refines the built chart instead of writing one from votes: it keeps the
  bar count, corrects spellings against the transcribed notes and names the
  sections. Without the AI (not configured, or switched off for the song)
  the built chart is the draft, where before there was a 503.
- **The timing map** is the builder's second output: a `barmark-timing`
  v1 record of when each played bar starts in the recording, hashed to the
  chart it fits (`chart.hash`, FNV-1a 64 over the canonical print), with
  `source` "detected". When the AI's refinement keeps the bar count the map
  is re-hashed to the refined chart; when it changes it the map is dropped
  with a warning on the card. Saving the draft stores the map and the
  builder's confidence record (experimental: a number per bar and slot) in
  `song.chart_timing` and `song.chart_confidence` after `checkTimingMap`
  against the stored text; a chart edit whose hash no longer matches clears
  both. "Place from chart" (the chart aligned to the stems, above) saves the
  alignment's bar starts as a map with `source` "aligned" when the aligned
  score is the band's own chart (since 2026-11-26 listen's map, clamped to
  the recording: "The math is `@barmark/listen`'s").
- **The player follows the map when asked** (v0.245.0). A timing map
  converts to the player's `BarGrid` exactly, one tempo segment per bar
  (`utils/barGridOfTiming.ts`: the bar's beats over its span; meters from the
  song's changes; `startAt` the first bar's start; bars counted in recording
  order), and `songGrid(changes, startAt, timing, use)` is the one place
  that chooses between it and the declared tempo's grid. The song page, the
  stem player (readout, click, snapping), the section timeline, the
  song-check and the server's position formatting all take the grid from
  it, so with `song.use_chart_timing` on, every bar line sits where the
  recording's bars are, and a new chord draft is built on those bars (the
  brief's "alignment's bar starts when present"). The switch is **off by
  default** (the click is what plays) and lives in the Tempo & key tab's
  "Bar timing" block, which says where the map came from and how many bars
  it has, with Follow / Stop and Forget; a chart edit that drops the map
  turns the switch off with it.
- **Readouts show written bar numbers** (2026-11-09, stem-shovel issue
  #16; **reversed 2026-12-07**: the transport counts play positions on
  every song, and only the pickup as bar 0 is kept, "Written or played
  bar numbers" above). The map keys bars on their play position (`index`), unique across
  repeats and replays, so a grid built from it numbered every readout by
  play position: after a repeat or a D.C. the transport said "9 | 1" where
  the chart says bar 5. `barGridOfTiming` now takes the song's chart text
  and, when the map's chart hash matches it, sets `BarGrid.written` (each
  grid bar's written number, `utils/writtenBarsOf.ts` from barmark's
  `PlayedBar.written`); `formatPosition` prints it and `parsePosition`
  reads a typed bar as a written number (the first pass of a repeated bar).
  Lookups, seeks, section starts and everything stored stay on `index`.
  The draft card's section line maps the draft's own chart the same way.
  Since barmark 0.22 (bumped 2026-11-10; 0.23.1 on 2026-11-11) a chart's pickup is written bar 0
  (grammar 2.4) and the first full bar 1, so a readout on the pickup says
  "0 | 1" and a typed `0|1` seeks to it; the Studio ruler is the Studio's
  own grid and is not a chart's.
- **An aligned map is gated on its fit** (the app's `utils/alignmentFit.ts`
  until 2026-11-26; now listen's fit refusals, said in the same sentences
  by `utils/alignmentFitReasons.ts`). On
  Letter Lands (music from 0:00, 132 bpm, a 1.82 s bar) the alignment put
  bar 1 at 8.06 s with half-length bars at the head and ended 15 s early,
  Study 12's weak first and last boundaries, and following that map read
  "-8 | 3" at 0:00. So the alignment's bar starts are kept as the map only
  when bar 1 is within one declared bar of where the sound starts, the
  median bar is within 15 % of the declared bar, and the chart's path cost
  beats the tritone control's by 1.5× or more; otherwise the sections are
  still placed and an info notification says which rule failed. The Bar
  timing block shows an aligned map's agreement ("bar 1 at 0:00, bars
  1.8 s (the tempo says 1.82 s)") so a member sees it before following.
- **The alignment's ends are repaired after the DTW** (stem-bench Studies
  26/26b/26c; the app's `audio/alignmentRepair.ts` until 2026-11-26, now
  inside listen's `alignChart`). The path is good through the
  middle of a song (0.2 to 0.4 s of the true bars on the MMKK set) and
  bad at both ends (3 to 23 s), whatever the cause (the bench's
  trim-to-drums ablation was ill-posed, so the sparse-intro story stays
  open). The repair leaves the path, its costs and the same-piece gates
  alone and works on the bar starts: (1) the bar period from an onset
  joint comb within ±10 % of the chart's declared bar, which measured
  within 0.02 % on all four songs where the median bar length is
  skew-biased (1.70 s for a true 1.82 s on Letter Lands) and a fitted
  slope 1 % off; (2) the phase from the median residual over the middle
  60 % of bars, a bar trusted when within a quarter period of that line,
  and a refusal when the trusted run covers under half the bars, which
  is what a wrong chart looks like (it caught the bench's own 15-bar
  fixture error on Eat All the Clocks); (3) the trusted span kept as
  aligned, the ends extrapolated at the comb period; (4) each end slid
  by at most a quarter period to the offset that maximizes detrended
  onset energy, the fence that keeps it off the half-bar backbeat (±0.5
  broke Peaceful Dreams' intro by 0.60 s). Measured: Letter Lands' ends
  7.3/15.3 s → 0.05/0.02 s, Peaceful Dreams 6.6/23.3 → 0.06/0.11 s, Mop
  Heart accepted with a 0.32 s outro residual inherited from its own
  middle. `Alignment.barStarts` are the repaired starts, `rawBarStarts`
  the path's own, `repair` the period, the per-bar aligned/extrapolated
  confidence and the slides, null on a refusal, which the fit gate
  reports as the chart not lining up through the middle.
- **Where an alignment's time goes** (Node, a 140 s recording, a 76-bar
  chart): the repair's onset envelope 1.55 s, the recording's chromagram
  0.48 s, the render's 0.45 s, the render itself about 0.4 s, both
  warpings together 0.19 s. The warping is nearly free; the spectral
  analyses are the cost. So the envelope ran in its own worker
  (`workers/alignmentEnvelope.worker.ts`, gone since 2026-11-26: the two
  feature workers of "The math is `@barmark/listen`'s" split the work the
  same way) at the same time as the path worker, and `repairAlignment`
  joined the two on the main thread (the comb is milliseconds); the
  envelope packs two real frames into each
  FFT and takes the magnitude with a square root instead of `hypot`,
  which matches the plain computation to rounding and leaves the
  envelope the bench measured with (22,050 Hz, a 2048 window, hop 256)
  as it is (every frame within 4e-6 of the old values). Letter Lands in
  the browser: 7 s before, about 4.3 s after; the path worker (render,
  two chromagrams, two warpings) is now the long pole. Do not shrink the
  envelope's window to go faster: the repair's numbers were measured with
  it.
- **The grid is re-phased onto the onset lattice** (2026-11-08, stem-bench
  Study 27, recipe v5; `alignmentRepair.ts` `rephaseGrid`, listen's since
  2026-11-26): after the
  phase line and the trusted span of recipe v3, the ENTIRE uniform line
  slides once onto the onsets by `combSlide`, fenced at ±0.5 beat
  (`REPHASE_FENCE_BEATS`, the bar over the meter's beats,
  `utils/meterBeats.ts`), and every bar ships on the slid line; a bar's
  confidence is "aligned" where the warping's own start agrees within a
  quarter bar, else "re-phased". The bench found the warping's middle
  carries a coherent sub-beat phase offset at fast tempos (Mop Heart, 224
  bpm in 3/4: 0.38 s against the adjudicated anchor), which v3's ends-only
  repair copied; the onset lattice, not the warping's phase, is where the
  notes are. Half a beat reaches that and never the neighboring beat.
  `Alignment.repair` is `{ period, confidence, delta, rephased }`; the
  refusal (null, the wrong-chart detector) is unchanged. `repairEnds`
  stays as the v3 reference. **The envelope's lead**: `onsetEnvelope`
  stamps a frame at its window's start, so a hard onset reads about 70 ms
  early (measured, constants `ONSET_ENVELOPE_LEAD_SEC`); v3 never showed
  it, v5 would have put every bar there, so `repairAlignment` adds the lead
  back. On the pad fixture the re-phased starts sit within 25 ms of the
  truth, mean within 15 ms, where the uncorrected line sat 70 ms early.
  The bench measured Study 27 through the same envelope: its 50–70 ms
  residuals on the real songs are this lead (docs/bench-brief-v5-backbeat-2026-11-08.md
  tells it so).
- **The recording's features are cached per song in the browser**
  (2026-11-08, `audio/alignmentFeaturesCache.ts`, IndexedDB
  `stem-shovel-alignment`): the mix's chromagram (flattened, 12 a frame),
  its audible span and its onset envelope depend on the stems alone, not
  the chart, so a second "Place from chart" after a chart edit skips them.
  The key (`utils/alignmentFeaturesKey.ts`) was `af1:<rate>:<the source
  renditions' mediaCacheKeys, sorted>`: pathnames are never reused, so the
  set names the audio, and `af1` was the feature code's version. Since
  2026-11-26 the record is listen's `Features` and the prefix is
  `lf<FEATURES_VERSION>` ("The math is `@barmark/listen`'s"). On a hit no
  feature worker starts and the mono mix is not made; a record at
  another rate is a miss; at most 24 records, the oldest written going
  first; the house browser-cache contract (never throws, a failure is a
  miss or a no-op). Letter Lands in the browser: 4.8 s on a miss, 3.4 s
  on a hit; what remains is the chart's render, its chromagram and the two
  warpings.
- **The saved draft is canonical**: `saveChartDraft` parses the text and
  stores `printChart`'s output when it parses without errors, as the editor
  normalizes; a draft with errors is stored as written and its diagnostics
  shown.
- **Chord typesetting** in the documentation PDF comes from
  `@barmark/render`'s `typesetChord` and `glyphs` (exported since 0.16.0);
  the app's copies (`utils/typesetChord.ts`, `utils/accidentalGlyphs.ts`)
  are gone.

## The tracker's bars (2026-11-11)

A generated draft's bar lines are the bars the recording plays, read by a
beat tracker, not an even grid laid from the song's declared tempo.

- **The tracker** is Beat This (CPJKU, MIT), the small0 checkpoint,
  chosen by stem-bench Studies 36b to 41 as the one tracker to ship on
  full-band material: within two chord roots of madmom on ten of ten
  drafts, none confidently wrong. The model is the bench's export at
  1500 frames (Study 42; `src/lib/server/beatThis/model.json`, 9.9 MB,
  verified against the Python package to 7e-5). An export traced at a
  shorter length is a different, worse tracker (FINDINGS), so the window
  is never another length.
- **Where it runs.** In the chords job (`src/lib/server/chords.ts`), on
  the same 22050 Hz mono decode the chord model reads, in a child
  process through the runner both models share
  (`src/lib/server/ort/child.ts`). About 50 s for a four-minute song on
  the VM. The pipeline is the package's, ported: the log-mel front end
  (`utils/beatThisLogMel.ts`), 1500-frame windows with a 6-frame border
  stitched keeping the earlier window (`beatThisChunks`, `beatThisChunkOf`,
  `beatThisStitch`), the minimal postprocessor with no DBN
  (`beatThisPeaks`, then each downbeat moved to its nearest beat by
  `@barmark/listen`'s `snapDownbeats`, which replaced the app's own
  `beatThisDownbeats` on 2026-11-26). Fixtures from the bench pin
  every stage to the package's numbers (`tests/fixtures/beat-this`).
- **What is stored.** `song.beats_json` (`BeatThisBeats`: beats,
  downbeats, the duration read, the export's version) with `beats_key`
  naming the mix, beside the chords and written with them (migration
  0120). A song wants the job when either key is behind its mix
  (`songWantsChords`), which is also how songs read before this get their
  beats. A tracker that fails stores empty beats and the chords still
  store; the draft then keeps the declared grid.
- **The draft's grid** (`utils/trackerBarGrid.ts`): every downbeat a bar
  line as read (Study 41, Ask B), with two rules of ours on top, from
  the five dev recordings and then measured by stem-bench Study 44.
  Adjacent half bars are joined: the tracker read one song's intro as
  fifteen two-beat bars, which a chart would draw as fifteen bars of 4/4
  (Study 44: four drafts on the joined grid graded identically to the
  bars as read, with fewer bars; and a 6/8 song read half in threes stays
  on the tracker only when joined). And a reading whose bars do not
  settle on one count of beats (under 40% at the usual count) is not
  used: a 3/4 at 224 bpm came back as bars of 2 to 6 beats in no
  pattern. The share keeps a reading with no bar off the chart; it does
  not predict a wrong bar (Study 44: at 0.6 it removed more right
  readings than wrong, so 0.4). The meter is Study 41's label (modal
  beats per bar: 6 is 6/8, 3 is 3/4, else 4/4); the tempo is the grid's
  own, derived by `@barmark/sync`.
- **The arithmetic is `@barmark/listen`'s** (since 2026-11-26, issue
  #17): `trackerBarGrid` is a call to the package's `gridFromBeats`,
  which is a port of the app's own `trackerBarGrid`, `beatThisGrid` and
  `beatThisDownbeats`, so the app, the bench and the package run one
  copy. Before the app's copy went, the two were run side by side on the
  five dev readings (`docs/bench-reply-beats-2026-11-11.json`) and on
  400 seeded readings with half bars, odd bars and loose downbeats: the
  same bars, meter and bar length every time, and the same readings
  turned away. A test keeps the dev readings' bar counts (144, 72, 69,
  66, and Mop Heart turned away). The thresholds are the package's
  defaults, set from the same studies: `TRACKER_MIN_BARS` 4,
  `TRACKER_MIN_STEADY_SHARE` 0.4, `TRACKER_MIN_CLOSING_SHARE` 0.5. A
  refusal of any kind (too few bars, bars that do not settle, stored
  beats it cannot read) is "no tracker grid", as before. Two things the
  package offers are not taken yet. It reports a **pickup** (the beats
  before bar one, written as a bar 0 when they measure one beat to half
  a bar): the draft still leaves those beats off the chart, since a
  draft with a bar 0 changes how its sections and its bar one are
  placed. And it compares a **declared** tempo and meter
  (`tempo-drift`, `meter-differs`): `trackerGridNote` keeps its own
  comparison, because the declared bar it measures against comes from
  the app's own timeline (the tempo in force at the song's start of bar
  one, ramps included, counted in the meter's bottom note), which the
  package is not given.
- **The build** (`buildChartFromDetections`, `draftChart`): on the
  tracker's bars when they stand and the chord model named the chords;
  the model's frames are voted onto those bars, the song's keys are
  kept, and its tempo and meter changes, which sit on the declared
  timeline, are left out. The AI gets the tracker's meter and no notes
  per bar (the browser's sit on another grid). Otherwise the browser's
  grid, as before. The draft carries its grid back (`barStarts`), and
  the generated chart's sections are placed on it.
- **When the recording and the song's settings disagree**
  (`utils/trackerGridNote.ts`): the meters differ, or the declared tempo
  makes a bar more than 4% longer or shorter than the tracker's,
  compared in seconds a bar so a tempo's counting unit never enters. The
  draft says so first among its diagnostics, and "Generate chart" holds
  it on the card instead of saving, unless the tempo was one the run
  itself had just detected. Nothing about the song's settings, the
  player's count or any saved chart changes.
- **Bar one.** "Generate chart" on a tracker draft saves the draft's
  first downbeat as the song's start of bar 1, the tempo left as it is,
  so the player counts the bars the chart draws
  (`SongChordDraft#useTrackerBarOne`). Not when the song has a start of
  bar 1 of its own, nor when the recording and the settings disagree
  (the draft is held). The browser's placement, whose bar one belongs to
  a grid the chart does not stand on, is used only for a draft on the
  browser's grid; the step now runs after the draft for both.
- **Holds** (`generatedChartVerdict`): on the tracker's bars the
  detected-grid hold and the drift hold do not apply (Study 41, Ask C:
  the first held every automatic draft, the second fired at metrical
  folds); the thin-transcription hold stays. On the browser's grid all
  three stand as before.

## The chartless grid: bar one from the stems (2026-11-08)

A song with no chart drafts its chords on a bar grid, and until today that
grid was the declared tempo (often the detector's rounded value) counted from
`startAt`, or from 0:00 without one. stem-bench Studies 28 to 31c measured
what the stems alone can say about that grid and what they cannot:

- **The lattice is exact; the downbeat is one bit.** The onset comb's bar
  period (`jointOnsetComb`, the same comb the alignment's repair uses)
  measured within 0.02 % of the truth on four real songs, the beat lattice
  sits on the notes, and the song's length comes out within one bar. The
  one thing the comb gets wrong is which lattice beat is bar one: its own
  bar-phase landed on the backbeat on two of four songs (Study 28), and
  three cheap scorers tried next (chroma novelty, kick-band onsets, raw
  comb phase) never earned the right to overrule it (Study 30).
- **Three witnesses do** (Studies 31/31b/31c; the app's
  `audio/chartlessGrid.ts` until 2026-11-26, now `@barmark/listen`'s
  `findGrid`).
  _Time zero_: a DAW bounces from a bar line, so 0:00 snapped to the
  nearest lattice beat votes for that beat's class when it is within a
  quarter beat (on the bench the distance was 0.06 to 0.08 s on every song,
  the onset envelope's lead, so the lattice is lead-corrected first;
  `ONSET_ENVELOPE_LEAD_SEC`). _Harmonic rhythm_: the chord model's stored
  runs voted per beat, the changes between consecutive beats counted by
  beat-in-bar class; the class with the most changes votes (4 of 4 on the
  bench, margins from 19 vs 14 to 46 vs 11). _Section scale_: beat-
  synchronous chroma through a checkerboard novelty kernel at 8 and 16
  beats, the peaks counted by class (4 of 4). Crashes and a drum-stem
  witness were measured too and dropped (1 of 4; the stem witness vetoed
  itself).
- **The vote** is the bench's registered one: weights 2, 2 and 1, decided
  when the top class scores at least 2, leads the runner-up by 1 and the
  comb's own class by 2 (or is that class); the chord witness abstains
  unless its top class holds 1.2 times the runner-up's changes (the rule as
  the bench's validated run applied it, Study 32). Undecided means no
  placement: the draft keeps the declared grid as before.
  With the vote the bench's chartless drafts reached the chart-informed
  reference exactly on Letter Lands (94.7 %) and above it on Peaceful
  Dreams (99.3 %), where the comb's own class had them at 81 % and 61 %.
- **Bar one contains the first sound** (Study 31c). A class names a
  position modulo one bar, and the wrong representative put bar one a whole
  bar late and collapsed the drafts; the placed bar one is the class's last
  lattice point at or before the first audible sound plus a quarter beat.
- **The member's start wins.** A song whose "Start of bar 1" is set skips
  the vote: the lattice's exact period, bar one at the lattice beat nearest
  the start. A song with more than one tempo or meter, or a tempo ramp, is
  not placed (the comb assumes one period).
- **Where it runs.** "Detect chords" (`state/songChordDraft.svelte.ts`) gets
  the model's chords first, then places the grid in the browser
  (`audio/chartlessGridInBrowser.ts`, the worker plumbing both readings
  share in `audio/alignmentWorkers.ts` and `audio/monoOfBuffers.ts`): the
  recording's features come from the alignment features cache when it
  holds them, else from the two feature workers (since 2026-11-26 both
  `workers/recordingFeatures.worker.ts`, one computing the chroma and one
  the onset envelope), and the record is written so a later "Place from
  chart" is a hit. `findGrid` runs on the page: it is milliseconds. Cancel aborts the workers. In streamed
  mode this is the step that fetches and decodes the stems. The chords are voted on
  the placed bars, the draft and its timing map are built on them
  (`draftChart`'s `grid`), and the detected-chords card says where bar one
  landed and which witnesses agreed (`utils/chartlessPlacementLine.ts`).
  Nothing that plays changes: the map follows the existing switch, off by
  default. Any failure in the placement falls back to the declared grid.
  A bar one the vote puts before 0:00 was clamped to it (the draft's grid
  takes no negative time), a short pickup bar. Since 2026-11-26 listen
  reports a pickup apart from bar one, and the draft's grid starts at
  bar one.
- **Letter Lands on dev** (2026-11-08): period 1.8182 s (132 bpm exactly),
  the comb's own phase on beat four, all three witnesses for the same
  class (time zero 0.034 beat off, chord changes 22 against 13, 12 and 7,
  sections 22 of 24 peaks), bar 1 at +0.015 s where the v5 chart placement
  had +0.022 s, 78 bars to the end of the audio, 5 s on a cache hit. In
  DEV the result is on `window.__chartlessGrid`.
- **"Use as start of bar 1"** (2026-11-08). A placed grid can become the
  song's own: the button under the placement line writes bar one into the
  song's "Start of bar 1" and the lattice's tempo (60 × beats per bar ÷
  period, to two decimals) into its tempo change, in one command
  (`useChartlessGrid` in `remote/songs.remote.ts`, the values from
  `utils/chartlessGridUse.ts`), then the page's data is read again. Nothing
  happens unless the member clicks: the vote proposes, the member decides,
  and the next "Detect chords" skips the vote and places from the member's
  start (`byStart`).
- **"Generate chart from the stems"** (2026-11-08): the empty Chart tab's
  one-click run (`SongChordDraft.generateChart`, one Effect program in the
  class's fiber, so Cancel interrupts it at any step): the page's
  `ensureGrid` (Scan stems, which saves on a song with no rows) when the
  song has no grid; `#detect` (chords and placement); a decided placement
  written as the song's start of bar 1 and tempo (`useChartlessGrid`, a
  failure said and skipped); `#draft`; then the draft's sections at the
  placed bars' starts (only when the song has none) and the chart with its
  timing map (`saveChartDraft`, `replace: false`), the draft cleared and
  the page's data read again. The Docs panel shows the step (`progress`)
  with Cancel; the final notification is `utils/generatedChartLine.ts`.
- **Refusals are values** (2026-11-09). `chartlessGrid` answered with a
  result: the grid, or a refusal with its reason and the witnesses'
  readings (`no-input`, `undecided`, `no-fit`; since 2026-11-26 listen's
  `invalid-input` or `no-period`, `downbeat-undecided` and
  `nothing-fits`; the browser wrapper adds `unavailable` for no workers,
  no audio, a failure or a timeout). The
  draft state keeps the refusal beside the placement
  (`placementRefusal`), and `chartlessPlacementLine` says it on the
  Tempo & key tab: for an undecided vote, what each witness read ("the
  chord changes say beat 3, the recording's start says beat 1, the
  section changes abstain") and that the bars follow the song's own
  tempo and start. The grid's chord input is `@barmark/sync`'s
  `ChordRuns`, which the stored `ChordminiRuns` already fits;
  `chordminiBarChords` reads either, runs in seconds included. Both are
  the contract `@barmark/listen` will carry (stem-shovel issue #17).
- **The verdict before an unattended save** (2026-11-09,
  `utils/generatedChartVerdict.ts`). "Generate chart from the stems" no
  longer saves whatever the draft step returns. The draft is **held** on
  the draft card, with one notification saying why and nothing saved,
  when the run set the song's tempo and time signature from the stems
  itself (a song that had none; see below), when the placed bars
  settled more than 4 % off the declared tempo's bar
  (`GENERATED_MAX_GRID_DRIFT`), when the transcription at hand averages
  under three notes a bar (`GENERATED_MIN_NOTES_PER_BAR`), when it
  carries an error diagnostic, when its timing map was dropped (the
  refinement changed the bar count), or when more than half its bars
  have no chord the model could name (`?` or `N.C.`;
  `GENERATED_MAX_UNKNOWN_SHARE`, a provisional floor no study has
  measured yet). It is saved **with a note** in the notification when the
  vote left bar 1 unplaced or the chart carries warnings. A held draft
  keeps its Save as chart and Discard, so nothing is thrown away.
- **Why a detected tempo holds the draft** (2026-11-09, stem-bench
  Study 34). Twelve recordings from outside the band went through this
  path with every prior detected: five of the eight graded drafts were
  confidently wrong, and every one was wrong at the grid, from the
  detector's tempo level, meter or key (a waltz read as 4/4, a blues at
  half tempo). The draft step kept each wrong grid's bar count, so the
  dropped-map hold saw none of them. A wrong tempo is the one error the
  draft cannot show, so the run that detected it does not save
  unattended: the member checks the tempo and time signature the run
  just set (Tempo & key), then saves the draft from its card. The hold
  is the run's alone: the song records no source for its tempo, so a
  later Generate on the same song saves as before.
- **Why drift and a thin transcription hold it** (2026-11-09, stem-bench
  Study 34b, `docs/bench-brief-study34b-declared-priors-2026-11-09.md`).
  The same five recordings were run again with the true tempo and meter
  declared, and all five stayed confidently wrong, in two ways. Two were
  unevenly cut 78s whose grids settled 7.2 % and 8.9 % off the declared
  tempo, bars short: the comb's one fixed period cannot follow a
  recording whose speed wanders. Three landed their grids to the bar and
  still drafted wrong charts, because the transcription found 1.3 to 2.2
  notes a bar on acoustic-era audio (every modern recording measured
  gave 10 or more), and the draft filled the silence confidently. The
  draft's own shape showed neither (unknown share peaked at 0.36, the
  bar count matched), but both are visible before the model runs, in
  numbers the run already has: the placed grid's period against
  `barSecondsAt` of the declared grid, and the transcription's note
  count over the bars (`SongChordDraft` keeps it from either read; on
  the model path only when the server's transcription is complete, else
  the hold does not apply). The two thresholds are the bench's
  exploratory separation, set provisionally (4 % sits between the
  under-1 % grids that held and the 7 % that drifted; three notes a bar
  sits just above the starved recordings) until a registered study on
  fresh recordings sets them. The detector's own tempo confidence also
  separated right from wrong in that study (about 0.84, two safe-side
  errors in twelve) and is a candidate refusal for an automatic mode,
  not used here.

## The math is `@barmark/listen`'s (2026-11-26)

The recording-to-chart math the sections above describe moved out of the
app into `@barmark/listen` 0.2.2 (stem-shovel issue #17; the tracker side
is "The tracker's bars"). The package ported the app's code in the app's
order, so the studies' numbers and thresholds still hold; this section
says what moved, what stayed and what differs.

- **What replaced what.** `alignChart` replaced `audio/chartAlignment.ts`
  (the render, chromagram, warping and tritone control),
  `audio/alignmentRepair.ts` (the ends repair and the re-phase),
  `utils/alignmentFit.ts` (the fit gate) and `utils/alignedTimingMap.ts`
  (the map, which listen builds and checks). `findGrid` replaced
  `audio/chartlessGrid.ts`. `chromaFeatures`, `onsetFeatures`,
  `joinFeatures` and `readFeatures` (from `@barmark/listen/features`)
  replaced the feature code the workers ran. `constants/chartAlignment.ts`
  and `utils/chordPitchClasses.ts` went with them. No import from
  `@barmark/listen/stages` is needed.
- **Three workers.** The mono mix goes to two copies of
  `workers/recordingFeatures.worker.ts` at once, one computing the chroma
  and one the onset envelope (it imports only `@barmark/listen/features`,
  about 23 KB); the page joins the parts with `joinFeatures`
  (`audio/alignmentWorkers.ts`). `workers/alignChart.worker.ts` runs
  `alignChart` on the joined features. `findGrid` runs on the page. The
  90 s timeout, Cancel and "the placement never fails the draft" are as
  before.
- **The cache record** (`audio/alignmentFeaturesCache.ts`) is listen's
  `Features` record, read back through `readFeatures`, so a record of
  another shape or another feature version is a miss. The key is
  `lf<FEATURES_VERSION>:<rate>:<renditions>` (`lf1:` today), so the old
  `af1:` records are never read: each song's features are computed once
  more and the old records age out under the 24-record limit.
- **What stays the app's, and why.**
  - Its sentences: listen's refusals are mapped to the words the app
    already said (`utils/alignmentFitReasons.ts` for the fit,
    `utils/chartlessPlacementLine.ts` for the grid,
    `audio/alignChartInBrowser.ts` for a refusal before the warping).
  - The placements: `utils/alignedPlacements.ts` reads the app's own
    bars of the chart (`barmarkChartBars`) at listen's aligned bar
    starts, with listen's same-piece gate and local costs. listen's own
    placements name a section only by heading or rehearsal mark, so a
    score's read that names sections in words ("Chorus") would place
    none, and they count tempo in barmark's beat, so 4/4 at 120 going to
    6/8 at the same pulse is no change there where the song's unit
    counts 120 to 360.
  - The meter of a chart without `time:`: barmark reads it as 4/4, the
    app as the song's meter, so `utils/chartAlignInput.ts` aligns a copy
    with the song's `time:` line first, and `utils/timingOfText.ts`
    carries the copy's map back to the saved chart's hash. Not
    `@barmark/sync`'s `rehashTiming`: it refuses a copy whose bars differ
    in meter (`meters-differ`), which is the copy's purpose. The map holds
    only bar starts, so the hash is all that changes.
  - The tempo unit: listen counts grammar 2.1's beat (dotted quarters in
    6/8), the song its bottom note. `utils/listenDeclared.ts` gives the
    song's meter and tempo in listen's unit (6/8 at 120 is
    `{meter: "6/8", tempo: 40}`), and `chartAlignInput` converts the
    fallback tempo the same way.
- **Accepted differences.**
  - The map is clamped to the recording: bars past its end are cut
    (listen's `bars-cut` warning), and the shorter map is kept without a
    notice; the player follows it to where the recording stops.
  - A chartless grid's pickup is not bar one: listen reports it apart
    (`PlacedGrid.pickup`), the draft's grid starts at bar one, and the
    pickup's chords are left off the draft.
  - `not-same-piece` and `no-period` keep no map, said in the package's
    own words, since the app had no sentence for either.
  - Old cache records are recomputed (above).
- **How it was checked.** Before the old modules were removed, a
  temporary test ran them against the new path on twelve synthetic
  recordings (4/4, 3/4 with a backbeat, 6/8 with and without the chord
  model's runs, a 6/8 tempo change, a pickup, a lead-in at 44.1 kHz, the
  song's own start of bar 1, a wrong chart, a chart longer than the
  recording and a chart without `time:`): the features byte for byte,
  the grid, the alignment, the placements, the map and the notices
  matched apart from the differences above. In a browser on two dev
  songs the old and new paths gave the same timing map (76 bars, no
  difference) and the same chartless grid.
- **Not taken yet.** A draft that writes the pickup as bar 0 (barmark's
  grammar 2.4 has it; `chartFromDetections` would need the pickup's
  start).
