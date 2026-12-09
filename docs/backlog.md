# Backlog

What is wanted but not built: features Kevin has asked to keep for later,
and the feature requests users filed that he approved. Nothing here is
scheduled. An item leaves the file when it ships (the changelog is the
record of that) or when Kevin drops it. Before picking one up, check the
code and `CHANGELOG.md`: an entry can be out of date.

The daily report triage (`docs/security.md`, "Report triage") adds
approved feature requests under "From feature requests" by pull request.
Everything else is added by hand.

## Kept for later

- **Remove `Tuner.svelte`** one release after `TunerMachine.svelte`
  replaced it at every call site (the machines pilot). It is kept,
  unrendered, with a `fallow-ignore-file unused-file`, so the swap can be
  undone by one import per call site until then; if the gate says no,
  the swap is reverted instead (`docs/machines.md`).
- **Played bar numbers on a phone** (waiting on barmark, issue
  kevinpeckham/barmark#439, filed 2026-12-09). With Bar numbers on As
  played, the song page's default, the chart's number gutter is as wide
  as its longest label on every row: 87 px of a phone's 282 px chart
  where written numbers take 33, and a row with a longer label puts its
  numbers above its bars, out of line with the rest. The layout is
  `@barmark/render`'s; nothing to do here but take the release that
  changes it and look at a chart at 390 px afterwards
  (`.screenshots/chart-phone.mjs`).
- **A stem splitter** (Kevin, 2026-11-13). A tool that takes a stereo or
  mono recording and makes a set of stems from it. Nothing in the app
  separates sources today. A natural home is a tool page beside Convert
  with "send to a song"; the model would run in the jobs function like
  the chord and beat models, so its size, its speed on Vercel and the
  license of its weights decide which one. Worth a bench study first.
- **Lyrics transcribed from a recording** (Kevin, 2026-11-09). A song's
  Lyrics doc drafted by speech recognition from the vocal stem (or the
  mix when there is none). Nothing in the app does speech-to-text today.
  Open when picked up: which model and where it runs, lines timed to the
  chart's bars, and that it is a draft a member reviews, never saved
  unattended.

## Offered, not asked for

Noticed while working and put to Kevin; he has not said yes to any.

- **Existing songs' keys from their chords, in one pass.** The key from
  the chords (docs/audio-engine.md, "The key from the chords"; on dev
  since 2026-11-30) corrects a new upload's key and is offered by Scan
  stems, but a song uploaded before it keeps whatever key it has: nothing
  records whether that key was detected or typed. An admin pass could
  list the songs whose saved key disagrees with a sure read of their
  chords, for a member to accept one by one. Wait for the bench study of
  the rule before offering it.
- **Fewer bytes before Play when streamed.** mediabunny's `UrlSource`
  reads ahead hard, so a streamed song has 6 MB of 14 before Play on a
  fast connection (docs/stem-streaming.md, "The home demo"). Reading
  through `StreamSource` with ranges of the worker's own would hold it
  to the index and the first window.
- **More banjo tunings in the tuner.** It has a five-string's open G
  (v0.286.0, with the mandolin). Double C, open D, sawmill (G modal) and
  a four-string tenor are one row each in
  `src/lib/constants/tunings.ts`; which of them is Kevin's call.
- **A draft that writes a pickup as bar 0.** `@barmark/listen` reports a
  recording's pickup on both paths; drafts leave its beats off (v0.272.0).
- **A member limit for one account.** An admin can raise one account's
  storage, but only founder status lifts the six-member limit
  (`src/lib/utils/accountLimits.ts`).
- **History for help pages in the app.** Their versions are kept
  (`user_doc_version`), but only `bun run db:update-docs --list` and
  `--restore` read them.
- **Versions for an idea's notes and chart.** They keep none.

## From feature requests

- **Standalone Synth** (request `pvQkUOrj7GUek1Bo80h1k`, filed 2026-11-06, approved 2026-11-13): A new instrument that is a playable synth with keyboard and modular synth inspired controls, presets, etc.
- **Notifications on Project page** (request `J13m6JWtUSrTmdFRvaNMy`, filed 2026-10-30, approved 2026-10-30): Integrate notifications and / or latest activity in to Project page so users can see latest activity and notifications across songs.
- **DBFS, DBTP and LUFS** (request `Gl3V9rOh0P5pMXT3tub5c`, filed 2026-10-30, approved 2026-10-30): Being able to toggle meter into different views e.g. DBFS, DBTP, LUFS -- optionally show more than one meter at a time.
- **Option to show Guitar or Piano Chord shapes in Palette** (request `ijmsQ7EmtkFOpftEg2RA_`, filed 2026-10-28, approved 2026-10-28): Option to show guitar or piano chord shapes instead of staff in the center display in Palette
- **BandCamp Integration** (request `ITQ0FzBSooaZzyrENlrlC`, filed 2026-10-28, approved 2026-10-28): At minimum a link from an Artist profile page; would be nice to actually connect individual project songs to their final purchase location when they are available.
- **Public Artist Profile page** (request `QpaCWqZbMF5Jq4Go-bpLz`, filed 2026-10-28, approved 2026-10-28): A page where the public can learn about a band.
- **Convert PDF Engravings to MusicXML** (request `8Hi0BtviGbuqBSv3zVH08`, filed 2026-10-23, approved 2026-10-28): Be able to convert uploaded PDFs of musical notation to MusicXML format.
- **Adjust gain at clip level** (request `vlwr9MrzkLpbgm0glCiwo`, filed 2026-10-16, approved 2026-10-16): Hold alt and drag a clip up and down to adjust gain.
- **Control Input Source on Guitar Tuner** (request `luPSDSo446axV9aOxNMlW`, filed 2026-10-16, approved 2026-10-16): Be able to manually select input source for guitar tuner. Automatically set source to practice amp if practice amp is on especially on a pages like studio, stem player, and idea recorder where contex…
- **Visual Clipping Flags** (request `bjqizD1DbVxKdyBBfTWmI`, filed 2026-09-29, approved 2026-10-01): When mass-exporting, particularly with something like a mix group, particularly when you're resetting levels to make the most robust stems rather than stems that sit at a mixed level, it's easy to cl…
- **Project management** (request `jHP4gvsR-XsUGI4DzZdcA`, filed 2026-09-27, approved 2026-09-28): Deadlines, to-dos, important dates inside Projects
- **DAW Synching** (request `02eHik5faDG6HTWKqHtQC`, filed 2026-09-27, approved 2026-09-28): DAW source file storage an synching
- **Speech to Text** (request `oV13iA4t1RinZRW_uqWmc`, filed 2026-09-25, approved 2026-09-26): Speech to text for notes
- **Stems Extractor** (request `SZRZctSmYdTk5sfyYSeoz`, filed 2026-09-19, approved 2026-09-19): Split a stereo or mono recording into a set of stems. Optionally quantize first.
- **Demo Quantizer** (request `XDQy9c00r36fV1rfBMoAC`, filed 2026-09-19, approved 2026-09-19): Quantize a demo so it can easily be placed in a DAW with a fixed BPM.
- **Public Song Search** (request `959ad1ljr6FVxRJ5LqwfR`, filed 2026-09-19, approved 2026-09-19): For public songs, provide a page for searching / browsing them. Should be able to play MP3 mixes from them on the page. Support the search experience with tagging for public songs and projects.
- **Sign-in options** (request `NXw86TCe0gBJhKlUV2197`, filed 2026-09-19, approved 2026-09-19): Support magic link sign-in and Passkey sign in. (Passkeys are built; a magic link is what remains.)
- **Musicology Analysis** (request `FjwjUfzReHriWUvTnxETU`, filed 2026-09-19, approved 2026-09-19): Leverage an LLM to write an early-Pandora style musicology analysis of a song.
