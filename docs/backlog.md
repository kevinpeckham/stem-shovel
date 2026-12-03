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

- **OK Tuner's accessibility and usability work in the tuner** (Kevin,
  2026-12-02: "there were some a11y and usability improvements made in
  the standalone tuner that should also be included perhaps in a second
  pass"). After the machines pilot's strict parity lands, each is
  offered to Kevin for a yes or a no; the list and the rule for where
  the two tuners differ by decision are in
  `docs/foldkit-machines-design-2026-12-02.md`, "A second pass, after
  Phase 1", and the reasons in `~/projects/ok-tuner-foldkit/FINDINGS.md`.
- **Remove `Tuner.svelte`** one release after `TunerMachine.svelte`
  replaced it at every call site (the machines pilot). It is kept,
  unrendered, with a `fallow-ignore-file unused-file`, so the swap can be
  undone by one import per call site until then; if the gate says no,
  the swap is reverted instead (`docs/machines.md`).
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
- **The tuner shows that it is starting while its machine loads.** A
  press before the machine's script has arrived is kept and replayed,
  but nothing is drawn until then, where the original drew "starting"
  at once: up to a second on `/tuner` and four to nine on the home page
  on a throttled connection (docs/machines.md, "On production, before
  and after"). The bridge knows (`status` is `loading` with an event
  waiting); the component could draw its starting look from that.
- **The home page fetches the tuner's machine before the first press.**
  It loads on the first press only (Kevin's decision of 2026-12-02, so
  a visitor who never touches the tuner downloads nothing), which makes
  that press 80 to 165 ms slower on a fast connection and seconds
  slower on a slow one: the gate's 150 ms is at risk there. Loading
  when the tuner's tab is chosen, or when it scrolls into view, would
  give the fetch a head start for the visitors who get that far.
- **The home page downloads the demo song's stems at once, twice.** A
  first visit fetches about 29 MB of audio from Blob in its first two
  seconds, each stem file two times over, whether or not the visitor
  ever presses play (seen measuring the machines pilot, 2026-12-03). On
  a 1.6 Mbps connection everything else the page asks for queues behind
  it. Fetching on the first press of play, or when the player scrolls
  into view, and once, would change what a phone on a slow connection
  pays for the page.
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

- **Trim Silence** (request `mCqEb2wevsdgYOVM4ts9A`, filed 2026-09-19, approved 2026-09-19): Auto trim excess silence at the beginning an end of Idea recordings. Leaving a normal amount for a typical recording.
- **Standalone Synth** (request `pvQkUOrj7GUek1Bo80h1k`, filed 2026-11-06, approved 2026-11-13): A new instrument that is a playable synth with keyboard and modular synth inspired controls, presets, etc.
- **Notifications on Project page** (request `J13m6JWtUSrTmdFRvaNMy`, filed 2026-10-30, approved 2026-10-30): Integrate notifications and / or latest activity in to Project page so users can see latest activity and notifications across songs.
- **DBFS, DBTP and LUFS** (request `Gl3V9rOh0P5pMXT3tub5c`, filed 2026-10-30, approved 2026-10-30): Being able to toggle meter into different views e.g. DBFS, DBTP, LUFS -- optionally show more than one meter at a time.
- **Open Graph Support** (request `Hcz7NOYGUtaAOHDVleP0_`, filed 2026-10-30, approved 2026-10-30): Add Open Graph metadata to home page and any public-facing pages especially share-link pages so they appear properly in social media posts. Consider using automated screenshots to support.
- **Option to show Guitar or Piano Chord shapes in Palette** (request `ijmsQ7EmtkFOpftEg2RA_`, filed 2026-10-28, approved 2026-10-28): Option to show guitar or piano chord shapes instead of staff in the center display in Palette
- **BandCamp Integration** (request `ITQ0FzBSooaZzyrENlrlC`, filed 2026-10-28, approved 2026-10-28): At minimum a link from an Artist profile page; would be nice to actually connect individual project songs to their final purchase location when they are available.
- **Public Artist Profile page** (request `QpaCWqZbMF5Jq4Go-bpLz`, filed 2026-10-28, approved 2026-10-28): A page where the public can learn about a band.
- **Name Chords on Piano** (request `V8KL9jopR9ej4ew3Xi3Uw`, filed 2026-10-23, approved 2026-10-28): When a chord is played on the piano, it should show the chord name.
- **Make the staff larger on the Piano** (request `GegD1w6Hhnc05QRIb-UM_`, filed 2026-10-23, approved 2026-10-28): The notes are hard to read on the Piano display, make the staff larger.
- **Chord Finder** (request `yjnB0XAr_ZgEYGrhIPG8N`, filed 2026-10-23, approved 2026-10-28): Add a chord finder experience to the app
- **Convert PDF Engravings to MusicXML** (request `8Hi0BtviGbuqBSv3zVH08`, filed 2026-10-23, approved 2026-10-28): Be able to convert uploaded PDFs of musical notation to MusicXML format.
- **Enable loop play for stem player** (request `45l9g4wfaR_TwAkg7BCep`, filed 2026-10-17, approved 2026-10-17): Support looping playback for song sections or custom highlighted sections in chord player
- **Click track for Stem Player** (request `hjflwEIKC-4W_iBoSegHd`, filed 2026-10-17, approved 2026-10-17): Integrate the metronome with the stem player
- **Loop play** (request `2Wpc2igIyRpsQu5Kw2eSJ`, filed 2026-10-16, approved 2026-10-16): Be able to select a portion of the timeline to play in a repeating loop in the Stem player and in the multitrack recorder.
- **Adjust gain at clip level** (request `vlwr9MrzkLpbgm0glCiwo`, filed 2026-10-16, approved 2026-10-16): Hold alt and drag a clip up and down to adjust gain.
- **Control Input Source on Guitar Tuner** (request `luPSDSo446axV9aOxNMlW`, filed 2026-10-16, approved 2026-10-16): Be able to manually select input source for guitar tuner. Automatically set source to practice amp if practice amp is on especially on a pages like studio, stem player, and idea recorder where contex…
- **Key detection should allow for multiple keys within a song** (request `7O5o4E4v636hyDj5RoqLT`, filed 2026-10-08, approved 2026-10-09): https\[:\]//www\[.\]stemshovel.com/countermoon/projects/exile-and-endtimes/9-caught-you-thinking has a few different keys. The chart shows what I mean. I'd like it if I could override the detected key with s…
- **Chord Finder** (request `t_slh0MoHc7zDc4z97cF6`, filed 2026-10-07, approved 2026-10-09): Might be handy to have a chord finder built into the piano, a quick reference for how to play a given chord.
- **Forward in-song mixing decisions to the project-view player** (request `bgtyG1L-BeXjpN0SNdo5N`, filed 2026-09-30, approved 2026-10-01): I added a bunch of stems to a song that, without selective attenuation, result in buried lead vocals. On the song page, fader choices seem to be auto-saved, but they don't affect playback in the proj…
- **Visual Clipping Flags** (request `bjqizD1DbVxKdyBBfTWmI`, filed 2026-09-29, approved 2026-10-01): When mass-exporting, particularly with something like a mix group, particularly when you're resetting levels to make the most robust stems rather than stems that sit at a mixed level, it's easy to cl…
- **Make default text in the section dialog usable as an entry** (request `sZ9T_woQnb7sWWtv83-Zw`, filed 2026-09-28, approved 2026-10-01): I figured this out, but when I was first using the section dialog, it threw me. The entry comes up and "Intro" is filled in as the section name \(but it's default text\). I try to save, either with the…
- **Add a real time add-section button** (request `9LXb39suF5Kr_sK9xSkH8`, filed 2026-09-28, approved 2026-10-01): Like, the song is playing, and you click the button and the create section dialog opens with the time position at which you clicked the button already filled in.
- **Piano** (request `2COuyM7syrjW4kT_faA5r`, filed 2026-09-27, approved 2026-09-28): Keyboard playable piano / synth instrument. And perhaps also midi controller for connected instrument.
- **Project management** (request `jHP4gvsR-XsUGI4DzZdcA`, filed 2026-09-27, approved 2026-09-28): Deadlines, to-dos, important dates inside Projects
- **DAW Synching** (request `02eHik5faDG6HTWKqHtQC`, filed 2026-09-27, approved 2026-09-28): DAW source file storage an synching
- **Speech to Text** (request `oV13iA4t1RinZRW_uqWmc`, filed 2026-09-25, approved 2026-09-26): Speech to text for notes
- **Ability to Favorite Takes** (request `JToZf97uweO3WS1SclOq5`, filed 2026-09-24, approved 2026-09-26): Be able to indicate which takes are your favorite with stars or other symbol in ideas.
- **Stems Extractor** (request `SZRZctSmYdTk5sfyYSeoz`, filed 2026-09-19, approved 2026-09-19): Split a stereo or mono recording into a set of stems. Optionally quantize first.
- **Demo Quantizer** (request `XDQy9c00r36fV1rfBMoAC`, filed 2026-09-19, approved 2026-09-19): Quantize a demo so it can easily be placed in a DAW with a fixed BPM.
- **Public Song Search** (request `959ad1ljr6FVxRJ5LqwfR`, filed 2026-09-19, approved 2026-09-19): For public songs, provide a page for searching / browsing them. Should be able to play MP3 mixes from them on the page. Support the search experience with tagging for public songs and projects.
- **Sign-in options** (request `NXw86TCe0gBJhKlUV2197`, filed 2026-09-19, approved 2026-09-19): Support magic link sign-in and Passkey sign in.
- **Musicology Analysis** (request `FjwjUfzReHriWUvTnxETU`, filed 2026-09-19, approved 2026-09-19): Leverage an LLM to write an early-Pandora style musicology analysis of a song.
