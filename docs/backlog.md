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
- **Written or played bar numbers on a chart** (Kevin, 2026-11-28; issue
  #23). A switch beside the stem player between the chart's written bar
  numbers and numbers in play order, which `@barmark/render` 0.22.0
  draws. Charts are drawn on the server, so the switch draws the chart
  again. A pickup is bar 0 in played numbers and bar 1 in the timing map.

## Offered, not asked for

Noticed while working and put to Kevin; he has not said yes to any.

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

- **Trim Silence** (request `mCqEb2wevsdgYOVM4ts9A`, filed 2026-09-19, approved 2026-09-19): Auto trim excess silence at the beginning an end of Idea recordings. Leaving a normal amount for a typical recording.
