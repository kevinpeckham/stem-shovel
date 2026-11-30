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

- **Mandolin and banjo tunings in the tuner** (Kevin, 2026-11-24). The
  tuner has guitar, bass and ukulele tunings only
  (`src/lib/constants/tunings.ts`: one row a tuning, MIDI notes low string
  first). Mandolin is four courses of doubled strings, G3 D4 A4 E5, one
  target a course. A five-string banjo's open G is re-entrant (the high
  drone is string 5), as the ukulele row already is. Which banjo tunings
  beyond open G is Kevin's call.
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

- **The key from the detected chords** (2026-11-30, from the "new songs
  come out in B" report). The upload's key is the chroma profile's
  (`analysis.ts`), which cannot tell a key from its fifth when a part
  sits on the fifth: the reporter's vocal holds B over a song in E. The
  chord model already runs on every song's mix after an upload and its
  runs are stored (`song.chords_json`), but nothing reads a key from
  them; the stored key only goes into the draft, to spell roots. A
  first-cut rule (the share of chord time whose triad lies in a key's
  scale, plus half the share on the tonic triad; a minor key takes its
  major V) named the typed key on all seven it was tried on: the
  reporter's song (E major 1.20, then C♯ minor 1.00), Mop Heart's A and
  its B from 100 s, Eat All the Clocks, Letter Lands, Interbellum and
  Peaceful Dreams. Seven keys and no tuning, so a bench study on a
  corpus with typed keys comes before trusting it. To decide when picked
  up: whether the chords' key replaces a detected key the member has not
  touched or is offered beside it (the song does not record where its
  key came from), how it reports a change of key, and what a song marked
  "no AI" gets (no chords are read for it). stem-bench has no study of
  a key from detected chords (Study 7 measured a model reading a chart's
  chords: 12 of 12) and never ran a neural key model (Study 10: no
  permissively licensed weights). barmark has no key estimator, by
  design.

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
