# Stem Shovel

A web-based collaboration tool for musicians, bands and producers, run as a
service at [www.stemshovel.com](https://www.stemshovel.com) by Lightning
Jar. Each account holds projects; each project holds songs; each song holds
its stems, a chart, lyrics, notes, comments pinned to moments in the music,
demo recordings of the original idea, and credits (artists, composers,
producers) drawn from the account's artist directory. The song page plays every stem in
sync in the browser (or, in its Demos view, the demo recordings) (fader, mute and solo per stem, waveform seek, a section
timeline, timecode or bars), downloads stems, mixes and a zip, and edits the
documents in place; the project page lists finished songs, songs in progress
and song ideas with a playlist of every mix. Tempo, key and time signature
are detected at upload, and, unless an account or song opts out, Basic
Pitch transcribes the stems so a model can draft the chart. Viewing is public
by URL unless a project or song is made private; editing needs a signed-in
member, and a project can be restricted to the members added to it, with
viewers invited from outside. Beside the songs sit the tools a musician
reaches for: the Idea Recorder (takes from the microphone, with notes),
a chromatic tuner, a metronome, a piano and synth, and a drum machine (a step sequencer with
patterns, presets, two sampled kits and a synthesized one, WAV and MIDI
downloads, share links, saved beats, and a tutorial), the last three free
and public at `/tuner`, `/metronome`, `/drum-machine` and `/piano`, and a DAW
project converter at `/convert`, all gathered in the header's Tools menu. Every member has an inbox with optional email
digests. Sign-up is open by default (an operator can switch it back to
invitations and the waitlist), with a plan step; the free plan carries
storage and seat limits.

Stack: SvelteKit 3 + Svelte 5 (runes, remote functions), TypeScript, UnoCSS
(wind4, lightningjar.com's config), Vite+ (Vite, Oxlint, Oxfmt in one `vp`
CLI), `@sveltejs/adapter-vercel`, Vercel Blob for audio (a public and a
private store), Turso + Drizzle for data, Better Auth (email + password,
passkeys, optional TOTP two-factor), Upstash Redis for rate limits, Resend
for mail, Vercel AI Gateway for the AI features, varlock + 1Password for
configuration, valibot for validation, Sentry, Vercel Web Analytics and
Speed Insights. The full list, with credits, is on `/built-with`.

## Run it

```sh
bun install          # Bun is pinned via package.json `packageManager`
vercel link          # once; also pulls OP_TOKEN + OP_ENV_ID into .env.local
bun run stems        # generates 4 synthetic WAV stems + manifest into static/stems/
bun run dev          # open http://localhost:5173/ (predev stops if node_modules misses a pin: `bun install`)
bun run test         # Vitest, unit + component projects
bun run test:coverage # the same with V8 coverage: a summary in the terminal, the report in coverage/
bun run test:e2e     # Playwright against the dev server (through varlock for the bot's token)
```

URLs carry the account: `/[account]/projects` lists and creates projects;
`/[account]/projects/[project]` lists songs (finished, in progress, ideas),
plays the project playlist and holds the project's settings (name, URL,
privacy, no-AI, archive and delete); `/[account]/projects/[project]/[song]`
is the song page (player, stem rows with a per-stem menu, download row,
panelled settings popover (details, sections, tempo/key/meter, demo
recordings, options: privacy, finished and no-AI flags, delete), the chart / lyrics / notes / comments
panel with in-place editing and the AI chart draft); `…/[song]/chart`,
`/lyrics` and `/notes` are the full-page editors; `/ideas/recorder`
is the Idea Recorder (docs/demo-recording.md): the user's own ideas, each a
title, a markdown note board and numbered takes recorded from the
microphone (Record → Stop saves at once through a background upload queue;
names before, during or after; a "Take N" dropdown to jump between takes;
ceilings of 15 minutes, 2 minutes of silence and 32 MB), a searchable list
with per-idea and per-take menus, Recorder settings, and "Add as demo…" /
"Create new song…" which copy a take into a song as a demo;
`/[account]/settings` is the account (members, invitations, invite codes,
usage, plan). The recorder's toolbar carries the metronome, the drums and
the tuner (a wrench menu on a phone), so a take can be recorded to a click
or a beat that stays off the microphone. Neutral pages: `/` (the front
page with live demos of a public song, the recorder, the tuner and the
drum machine), `/tuner`, `/metronome`, `/drum-machine`, `/convert` (the tools, public
and indexable), `/dashboard` (where a signed-in person lands: each
account's recent work, their songs, sessions, ideas, loops and multitracks,
what is new, tools and more; docs/dashboard-plan.md), `/projects`, `/songs` and
`/sessions` (every project, song or session across their accounts,
sortable and filterable), `/inbox` and `/settings/notifications`, `/docs` (user
documentation, editable by system admins) and `/releases`, `/blog`,
`/pricing`, `/built-with`, `/feature-requests`, `/support`, `/waitlist`,
`/accounts`, `/settings/security` (two-factor and passkeys), `/admin`
(operators). Old `/projects…` and `/settings` addresses redirect to the
user's current account.

**Viewing is public, editing needs a signed-in member.** Anyone with a URL
can open an account's projects and play its songs; the controls (upload,
rename, delete, settings, the editors) appear only for members, and every
mutation checks membership on the server regardless. Sign-in is Better Auth
with email + password and a verified address (`/sign-in`, `/sign-up`,
`/forgot-password`), passkeys and optional two-factor
(`/settings/security`). Sign-up is open by default with a plan step; an
operator can switch it to invitation-only on `/admin/sign-up`, when an
invitation link, an account's invite code or an operator's new-account
code is needed and the waitlist returns. A project is open to every
member of its account unless restricted to the people added to it, and
any of them can invite a viewer by email. Mail goes through Resend. See
[docs/auth.md](docs/auth.md).

## Configuration

Secrets come from a 1Password environment through varlock; Vercel holds only
`OP_TOKEN`, `OP_ENV_ID`, `_VARLOCK_ENV_KEY` and the build-time
`SENTRY_AUTH_TOKEN`. Details, plus the Turso + Drizzle commands, Sentry,
analytics and the ESM-only rule for server dependencies, are in
[docs/environment.md](docs/environment.md). CI (GitHub Actions) runs lint,
check and the tests without any secret.

## Where things live

- `src/lib/audio/engine.svelte.ts` — `StemEngine`: one `AudioContext`, one
  `GainNode` per stem, all sources scheduled against the same clock timestamp.
  Public fields are `$state`, so components read `engine.position` directly.
- `src/lib/audio/peaks.ts` — reduces an `AudioBuffer` to 1024 peak values.
  Later this JSON is what gets stored in Turso alongside the Blob URL.
- `src/lib/components/` — `StemPlayer` (engine lifecycle + transport + rows),
  `Transport`, `StemRow`, `Waveform` (canvas + DOM playhead).
- `src/lib/server/data.ts` — every query, always scoped by `accountId`
  first. Projects, songs, and the three-step stem upload.
- `src/lib/server/blob.ts` — Blob auth + pathname layout
  (`accounts/<id>/songs/<id>/<stemId>.<ext>`, IDs so renames never move files).
- `src/routes/api/stems/` (reserve a row), `src/routes/api/upload/`
  (`handleUpload()` token exchange, only for reserved pathnames),
  `src/routes/api/stems/[id]/ready/` (browser reports duration, channels,
  peaks after decoding). `StemUploader.svelte` drives the three steps;
  `src/lib/upload.ts` is the shared browser half, also used by "Upload new
  version" (`/api/stems/[id]/replace` reserves a new `-vN` pathname for the
  same row — Blob serves files with a 30-day cache header, so a replacement
  needs a new URL — and deletes the old blob). Per-stem Download and the
  "Download Stems" button fetch the Blob files in the browser
  (`client-zip`, stored not compressed) so nothing goes through the server.
  Demo recordings (`src/routes/api/demos/`) and per-stem MIDI files
  (`src/routes/api/stems/[id]/midi/`) share the route and the three steps,
  minus the decode; `MidiBadge` / `MidiRoll` show a MIDI file as a piano
  roll in the row (`src/lib/audio/midi.ts` parses it in the browser).
- `src/lib/server/transcode.ts` — after an upload, ffmpeg (`ffmpeg-static`)
  renders an AAC playback rendition of each stem and an MP3 of each demo and
  take; page loads schedule any that are missing. `src/lib/server/mix.ts`
  renders MP3 mixdowns from the renditions: the original mix is cached in
  Blob and kept current as stems change, custom mixes
  (`?stems=id:gain,…&master=m`) render on demand. All of it runs in the
  app's own **jobs function**: `src/lib/server/jobs.ts` posts the job to
  `POST /api/jobs` after the response (`server/background.ts` wraps
  Vercel's `waitUntil`), and that route is its own Vercel function, the only
  one carrying ffmpeg and the transcription stack, so page functions stay
  small and start fast (docs/environment.md "Cold starts").
- `src/lib/remote/comments.remote.ts`, `CommentTimeline.svelte` — comments
  on a song (docs/audio-engine.md), with a `comment` table.
- `DemoRecorder.svelte`, `src/lib/audio/takeQueue.svelte.ts`,
  `IdeaNotesPanel.svelte`, `RecordingActions.svelte`, `ComboBox.svelte`,
  `ContextMenu.svelte`, `InfoTip.svelte`, `src/lib/remote/ideas.remote.ts` and
  `recordings.remote.ts` — the Idea Recorder (docs/demo-recording.md):
  MediaRecorder capture with a level meter and wake lock, the persisted
  upload queue (IndexedDB) that makes the next take instant, the idea's
  note board, the add-as-demo / new-song popover, and two reusable
  components that came out of the page. `src/lib/constants/takeLimits.ts`
  holds the ceilings; `src/lib/utils/takeStopReason.ts` decides a stop.
- `src/routes/+page.server.ts`, `SongPlayerDemo.svelte`, `SongDocsDemo.svelte`
  (its Comments panel in `SongDocsDemoComments.svelte`),
  `src/lib/server/songView.ts` — the front page demos a public song (chosen
  on /admin/home, stored in `app_setting`): the player with its downloads,
  and the documents panel, read-only, with the chart's chord spelling menu
  (`state/chordDialect.svelte.ts`, the choice shared with the song page);
  the song page loads through the same `songView`. The drum machine demo's starting beat (`homeBeat` in
  `app_setting`) is chosen by a system admin from the demo's own ⋯ menu.
- `src/lib/remote/waitlist.remote.ts`, `WaitlistForm.svelte`, `src/routes/waitlist/` —
  the beta waitlist with email confirmation and a separate consent to
  project updates (docs/auth.md); invites go out from /admin/waitlist.
- `src/routes/admin/`, `src/lib/remote/admin.remote.ts` — the operator's area
  (a side-nav layout with a page per concern: analytics, accounts, users, invite codes,
  bug reports, feature requests, AI requests, audit log), for users flagged
  by `bun run db:system-admin`.
- `scripts/user-docs/*.md`, `scripts/seed-user-docs.ts` — the starting user
  docs; `bun run db:seed-docs` adds the missing ones and
  `bun run db:update-docs <slug...>` refreshes named pages from the sources,
  skipping any edited in the app since (`--force` overwrites; `--list` and
  `--restore <slug> <version>` work with a page's versions).
- `extensions/behaviors/site_audit.ts`, `models/@kevin/site-audit/`,
  `workflows/workflow-site-audit.yaml` — the Swamp behavior type, the
  per-stage definitions and the workflow that run `audit:seo` and
  `smoke:urls` against a stage and keep the results as data
  (`bunx varlock run -- swamp workflow run site-audit --input stage=production`;
  docs/security.md "Through Swamp"). `.swamp/` is the run data, gitignored.
- `src/routes/docs/`, `src/lib/remote/userDocs.remote.ts` — user documentation:
  public pages, edited by system admins with `MarkdownDocEditor.svelte`, the
  editor the song-document pages use too.
- `src/lib/components/Piano.svelte`, `src/lib/audio/piano.svelte.ts`,
  `src/lib/audio/synthVoice.ts`, `src/lib/audio/pianoSamples.ts` — a piano
  and synth (docs/piano.md): a sampled grand (the Salamander, CC BY: a demo
  tier of thirty mp3s in `static/kits/piano/`, a standard and a hi-res tier
  in the Blob store, made by `bun run samples:piano`) and five synthesized
  sounds, played from
  the keys, the computer keyboard or a MIDI controller, with a sustain
  pedal and a rack of effects. `src/lib/audio/pianoFx.ts` and
  `src/lib/audio/fxStages.ts` hold the effects, shared in part with the
  drum bus; docs/effects.md is how they are engineered.
  `src/lib/remote/pianoPresets.remote.ts` and the `piano_preset` table keep
  named presets in an account, with the site's five defaults in an app
  setting and a browser's own in localStorage; `/piano#preset=…` shares one.
- `src/lib/components/TunerMachine.svelte`, `src/lib/machines/tuner/`,
  `src/lib/audio/pitch.ts` — a chromatic tuner (McLeod pitch detection
  in the browser) in the Idea Recorder's header, on the public /tuner
  page and on the front page. Its state and decisions are an Effect UI
  component with no view (`effect/ui`; a Foldkit program until
  2026-12-09), loaded in the browser through the bridge in
  `src/lib/machines/` and drawn by the component (docs/machines.md);
  `Tuner.svelte`, the component it replaced, was kept unrendered until
  the pilot's gate was passed on 2026-12-09 and is removed.
  Its settings choose the input, and beside a practice amp it follows
  the amp's input (docs/machines.md, "The tuner's input");
  `TunerPanel.svelte` is that tuner in a panel on the song page and in
  Dawn.
- `src/lib/audio/metronome.svelte.ts`, `Metronome.svelte`,
  `src/lib/audio/lookahead.ts` — the metronome: one engine per page (a
  lookahead scheduler on the Web Audio clock, shared with the drum
  machine), compact in the recorder's toolbar, full on /metronome; tap
  tempo in `src/lib/utils/tapTempo.ts`.
- `src/lib/audio/drumMachine.svelte.ts`, `drumRender.ts`, `kits/`,
  `DrumMachine.svelte`, `DrumTutorial.svelte`, `src/lib/constants/drumMachine.ts`,
  `drumPresets.ts`, `drumTutorial.ts`, `src/lib/val/DrumPatternSchema.ts` —
  the drum machine (docs/drum-machine.md): a project of patterns (4/4, 3/4,
  6/8; velocity per cell, pan and level per row, swing, humanize), two
  sampled kits from Groovie's CC0 one-shots in `static/kits/` and a
  synthesized one, presets, a tutorial, WAV (`renderDrumPatternWav`) and MIDI
  (`encodeDrumMidi`) downloads, and a versioned share link
  (`encodeDrumProject` / `decodeDrumProject`, pinned links in the tests).
  `src/lib/remote/beats.remote.ts` and the `beat` table keep beats in an
  account. The compact view sits in the recorder beside the metronome; the
  two never play together.
- `src/lib/server/notifications.ts`, `src/lib/utils/notificationPolicy.ts`,
  `src/routes/inbox/`, `src/routes/settings/notifications/`,
  `src/routes/api/notifications/digest/` — the inbox and email
  (docs/notifications.md): comments, stems, songs and demos in one's
  projects, accepted invitations, storage and seat warnings; email off by
  default per kind, at once or in a daily or weekly digest (a cron).
- `src/lib/constants/plans.ts`, `src/lib/utils/accountLimits.ts` — the free
  plan's storage and seat limits, enforced on upload and invitation;
  founder accounts are exempt; an operator can raise one account's storage.
- `src/lib/server/db/schema/projectMember.ts`, `ProjectPeople.svelte`,
  `src/lib/server/viewAccess.ts` — people on a project: restricted projects,
  project viewers (a project-level role, invited by email), the rules a
  page's `Viewer` carries.
- `src/routes/blog/` — posts written by system admins in the docs editor,
  on the `user_doc` table (`kind`, `published_at`); `src/routes/pricing/`
  and `src/routes/built-with/` — the plans and the technologies, with
  credits.
- `GlobalNav.svelte`, `GlobalFooter.svelte` — the header's Tools menu (the
  Idea Recorder for members, the tuner, the metronome, the drum machine)
  and the footer's two rows; `TuningForkIcon.svelte` and `IconDrumKit.svelte`
  are the tools' glyphs.
- `src/lib/remote/bugs.remote.ts`, `ReportForm.svelte` — "Report a bug" in the
  footer and "Request a feature" on /feature-requests for signed-in users,
  with an optional address for follow-up; a `bug_report` row (`kind`) and an
  email to every system admin; thumbs up and down from signed-in users sort
  the open ones; priorities, responses and completion on /admin, the
  requester emailed when a request ships.
- `docs/security.md` — the security model, what is enforced where, known gaps.
- `src/hooks.client.ts`, `src/instrumentation.server.ts`, `src/routes/+layout.ts` —
  Sentry in the browser and on the server, Web Analytics and Speed Insights
  (docs/environment.md); `src/routes/settings/security/` — two-factor.
- `src/lib/val/AccountPlanSchema.ts`, `PlanBadge.svelte`, `docs/billing.md` —
  plans: free for life, founder accounts, the cost model and the Stripe plan.
- `src/lib/audio/analysis.ts` — tempo, key and meter detection at upload;
  `transcribe.ts` + `chords.ts` — chords per bar via Basic Pitch;
  `src/lib/server/aiDetect.ts` — the AI chart check through the AI Gateway (docs/audio-engine.md).
- `src/lib/server/viewAccess.ts`, `src/lib/remote/share.remote.ts` — privacy:
  private projects and songs, viewing links (docs/auth.md).
- `src/lib/server/signUpGate.ts`, `src/routes/admin/sign-up/` — the sign-up
  rule Better Auth's user-create hook applies (docs/auth.md): open by
  default with plan terms to accept, or invitation-only on the operator's
  switch; invite codes live in `invite_code` and are managed from account
  settings.
- `src/lib/server/email.ts` — Resend: verification and reset mail for Better
  Auth, invitations (`/invite/[token]`) and share-by-email, from templates
  in `lib/utils/renderEmail.ts`.
- `src/lib/server/access.ts` and `src/lib/server/previewAuth.ts` — tenant
  checks (every query scoped by account; viewing public, editing for
  members) and the screenshot bot's token bypass (docs/auth.md,
  docs/agent-screenshots.md).
- `src/routes/[account]/…` — project list, project page (song list, "Add
  Song" popover, playlist player), song page (transport, stem rows with a
  per-stem menu, Uploads/Downloads menus, panelled settings popover,
  chart / lyrics / notes / comments), account settings; `src/routes/sign-in|sign-up`.
- **Chart, lyrics and notes**: three markdown documents per song
  (`song.chart_markdown`, `lyrics_markdown`, `notes_markdown`), edited at
  `…/[song]/chart`, `/lyrics` and `/notes` — one route, `[doc=songDoc]` — with
  `@kevinpeckham/woof-editor` (the same WYSIWYG-markdown editor replicator's
  blog uses) and a Rendered / Markdown toggle; the source pane is a textarea
  bound to the same editor state, so undo, discard and save cover both. Saved
  through the `saveDoc` remote form: `data.saveSongDoc` hash-gates a
  `song_doc_version` row (kind = chart | lyrics | notes; a private note's
  `mynotes` revisions sit there too, with the owner's user id) and keeps the
  last 10, which `history.remote.ts` lists and restores (comments keep
  theirs in `comment_version`); blanking a document with content needs a
  second save. The song page shows
  one document at a time behind a Chart / Lyrics / Notes toggle; `server/markdown.ts` renders
  with barkdown's renderer (what the editor seeds from) and
  `server/sanitize.ts`, an allowlist pass over parse5 (ESM; see "Server
  dependencies are ESM only" below). Typography for both is the
  `chart-body` shortcut (and `chart-editor` for the editor chrome) in
  `uno.config.ts` — every style in the app is a UnoCSS class or shortcut;
  there are no stylesheets of our own.
- `src/lib/val/` — valibot schemas, one file per concept as in replicator:
  the value array, the schema and the inferred type (`ARCHIVE_STATUSES`,
  `ArchiveStatusSchema`, `ArchiveStatus`). Table files import only the types;
  remote functions validate with the schemas at the form boundary
  (`ProjectSettingsSchema`).
- `src/lib/remote/*.remote.ts` — every server mutation is a SvelteKit remote
  `form` function (no form actions remain): create/update projects, create/
  update/delete songs, delete stems and demos, save chart/lyrics, account
  settings, sign out. Each validates with a
  `$val` schema, reports domain errors onto fields with `invalid()`, and
  derives redirect targets from the database rather than the request URL
  (inside a remote function `url` is the calling page only when a browser
  supplies it). Enabled by `experimental.remoteFunctions` +
  `compilerOptions.experimental.async` in `vite.config.ts`. The smoke script
  submits them the way the browser does, to `/_app/remote/<id>`; the id is
  read from the dev server's transform of the module.
- `src/lib/utils/` — one function per file, as in replicator's `$utils`
  (`slugify`, `formatTime`, `parseTimecode`, `toRoman`, `isTextEntry`,
  `timelineKinds`, …); `src/lib/constants/` holds the shared constants
  (stem and demo formats and limits, frame rates, position modes, song
  change kinds). Imported as `#lib/utils/<name>.js` and `#lib/constants/<name>.js`.
- `src/lib/components/ProjectPlayer.svelte` — the project page's playlist
  (a plain `<audio>` streaming each song's cached mix); `src/lib/keys.ts`
  is the shared "is this text entry" rule behind the Space shortcut.
- `scripts/make-test-stems.mjs` — synthetic test audio, no ffmpeg needed.

## Documentation

- `/releases` — the user-facing release notes, rendered from [RELEASES.md](RELEASES.md) (bundled at build time); CHANGELOG.md is the full record.
- [docs/data-model.md](docs/data-model.md) — accounts → projects → songs → stems and demos, chart/lyrics/notes versions.
- [docs/security.md](docs/security.md) — the security model, what is enforced where, error reports and analytics, known gaps.
- [docs/billing.md](docs/billing.md) — what an account costs us (Blob, Turso, Vercel), the free/founder tiers, and the plan for Stripe subscriptions.
- [docs/environments.md](docs/environments.md) — the three stages (dev, staging, production), each with its own 1Password environment, Turso database and Blob stores; migrations per stage; snapshots and restores.
- [docs/demo-recording.md](docs/demo-recording.md) — the in-app demo recorder: what shipped, the plan it came from, and the phone realities.
- [docs/effect-adoption.md](docs/effect-adoption.md) — the Effect library assessed against the server's error handling, timeouts and cleanup today; a Phase 0 of plain fixes and a pilot on the mix job, with its evaluation criteria.
- [docs/daw-sync.md](docs/daw-sync.md) — DAW project storage and sync as a paid add-on (research): sizes, who has tried, costs, three options, a recommendation.
- [docs/drum-machine.md](docs/drum-machine.md) — the drum machine: what the precedents teach, the phases shipped and planned, the pattern model, the share-link format, the samples and their credits.
- [docs/notifications.md](docs/notifications.md) — the inbox, email and the digest: what is sent, to whom, and when.
- [docs/dashboard-plan.md](docs/dashboard-plan.md) — the dashboard a signed-in person lands on: the decisions (per user across accounts, always the landing, onboarding as the empty state) and the steps, one release each.
- [docs/environment.md](docs/environment.md) — varlock + 1Password, Vercel, Sentry, the ESM-only rule, Turso + Drizzle.
- [docs/auth.md](docs/auth.md) — Better Auth: sign-in, passkeys, two-factor, open and invitation-only sign-up, invitations and the waitlist, memberships and project people, what is public, what needs a member.
- [docs/styling.md](docs/styling.md) — the lj-website UnoCSS setup and the "utilities only" rule.
- [docs/audio-engine.md](docs/audio-engine.md) — the engine, progressive loading, memory limits, keyboard.
- [docs/stem-engine.md](docs/stem-engine.md) — a plain-language tour of the StemEngine: graph, loading, sync, transport, mixing.
- [docs/uploads-and-blob.md](docs/uploads-and-blob.md) — the three-step upload, replacements, renditions, mixdowns, demos, downloads.
- [docs/testing.md](docs/testing.md) — Vitest: unit and component projects, helpers, what is mocked.
- [docs/agent-screenshots.md](docs/agent-screenshots.md) — `bun run shot` and the Playwright MCP.
- [CHANGELOG.md](CHANGELOG.md) — releases, the technical record, and [RELEASES.md](RELEASES.md), the user-facing one; cut one with the `/release` skill.
- [CLAUDE.md](CLAUDE.md) — conventions and the working agreement for the agent.

## License

Apache License 2.0 — see [LICENSE](LICENSE). Use the code in your own
projects, modify it, redistribute it; the license grants a patent license
too and asks only for attribution. Stem Shovel the service is run by
Lightning Jar. Security reports: [SECURITY.md](SECURITY.md).
