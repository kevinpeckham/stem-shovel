# Data model plan: accounts, users, projects, songs

Status: **implemented** (migration `drizzle/0000_*.sql`). This document is
the rationale; the schema files under `src/lib/server/db/schema/` are the
source of truth. Differences from the original proposal: `stem.sample_rate`
was dropped (the browser only sees the resampled rate), `stem.url` is `""`
while an upload is in flight because the Blob URL is unknown until the file
exists, and all `relations()` live in `schema/relations.ts` so table files
form a DAG instead of importing each other.

## Shape

```mermaid
erDiagram
    user ||--o{ account_member : "belongs to"
    account ||--o{ account_member : "has"
    account ||--o{ project : "owns"
    project ||--o{ song : "contains"
    song ||--o{ stem : "made of"
    song ||--o{ demo : "remembered by"
    song ||--o{ share_link : "shared via"
    user ||--o{ short_link : "minted"
    user ||--o{ stem : "uploaded"
```

- **user** — a person who signs in. Columns follow Better Auth's core `user`
  shape so adding Better Auth later (as replicator did) needs no migration of
  this table. Better Auth's own tables (`session`, `verification`, and its
  provider-credential table) are added with it, not now.
  **Deletes are explicit.** Turso runs with `PRAGMA foreign_keys = 0`, so the
  `onDelete: cascade` and `set null` rules below never fire on their own;
  `src/lib/server/cascade.ts` removes a parent's children in the order the
  graph demands (song → credits, doc versions, comments, links, demos, stems;
  project → songs, links; idea → takes; artist → people, credits; account →
  all of it; user → memberships, sessions, sign-in records, two-factor,
  passkeys, votes, comments, and the author cleared elsewhere), and
  `scripts/sweep-orphans.ts` finds and removes what older deletes left.

- **account** — the tenant: a studio, band, or client workspace. Everything
  else hangs off an account, and every query is scoped by it. `plan`,
  `is_founder` and `storage_limit_bytes` (an admin's override, null = the
  plan's) decide what it may hold (docs/billing.md; `src/lib/utils/accountLimits.ts`).
  `default_artist_id` (migration 0049, no FK: artist imports account) names
  the artist every new song is credited to as performer, or null.
  `image_url` (migration 0052; also on `artist`, and on `project` from
  0053, which drops the one 0052 put on `song`) is a picture the browser
  shrank to 1024 px and uploaded through `images.remote.ts`, kept in Blob
  under the account (a private project's in the private store); a new image
  gets a new pathname and the old file is deleted.
- **user** also carries `plan_terms_accepted_at` (migration 0058): when the
  person accepted the plan terms at sign-up; null for users made by scripts.
- **notification** / **notification_preference** — a person's inbox items
  and how they want to hear about them (migration 0060; docs/notifications.md).
- **account_member** — which users are in which account, with a role.
- **project_member** — who is on one project besides the account's owners and
  admins (migration 0059): an account member added to a restricted project
  (`member`) or a viewer invited from outside the account (`viewer`).
  `project.is_restricted` closes a project to everyone else; an invitation
  with `project_id` is a viewer's (docs/auth.md).
- **project** — a grouping of songs inside an account: an album, a session, a
  client job. Slug unique within the account. `type` (album, ep, single,
  soundtrack, compilation, demos, other; migration 0049) labels the page;
  a project's artists are not stored but derived from its songs' performer
  credits ("Various artists" from four).
- **song** — one piece of music with N stems. Carries the musical metadata
  (bpm, key) and the denormalized `account_id` so tenant scoping never needs a
  join through `project`.
- **song.sections** — the song's structure as JSON, `[{ name, start }]`
  with `start` in seconds, kept sorted; empty means no timeline. Marks are
  song-level, so replacing a stem never moves them.
- **song.changes** — tempo, key and time signature as timed changes,
  `[{ kind, start, value }]` with `kind` tempo | key | meter, `start` in
  seconds and `value` as text ("120", "F#m", "6/8"), sorted. The old
  single-value `bpm` / `musical_key` columns are gone (migration 0016).
- **stem.midi_url / midi_pathname / midi_filename / midi_size_bytes** — the
  stem's optional MIDI file in Blob (migration 0020); null when none.
- **stem.wave_url / wave_started_at** — the address in Blob of the
  playback rendition's detail peaks, which a zoomed row of a streamed
  stem draws from, and the claim on making them for a rendition rendered
  earlier (migration 0128; docs/stem-engine.md, "Detail for a streamed
  stem"). Null until made; the file goes wherever the rendition goes.
- **song.version** — the song's own semantic version ("0.0.1" by default),
  managed by the user: nothing bumps it automatically, but after a stem is
  added, replaced or removed the song page offers a patch, minor or major
  bump. **song.stems_updated_at** is stamped by the server on those same
  three events (backfilled from the newest ready stem in migration 0019).
- **song.frame_rate** — 23.976 | 24 | 25 | 29.97 | 30, for timecode display
  and entry (25 by default, as in Logic).
- **song.start_at / end_at** — seconds where bar 1 begins and where the song
  ends (null = 0 / the last stem), for the bars readout and the timeline.
- **chat_message** — a message in a song's chat (docs/chat.md): plain
  text by someone on the project, `edited_at` after an edit; no revision
  history. Deleted with the song, the account and the author.
- **chat_read** — when one person last looked at one song's chat
  (`user_id`, `song_id` primary key; `read_at`), for the tab's unread dot
  and the "New" line. Deleted with the song and the user.
- **dashboard_pin** — one thing a person pinned to their own dashboard
  (docs/dashboard-plan.md, step 5): `user_id`, `kind` (song, project,
  session, setList) and `target_id` as the primary key, with `account_id`
  for the tenant sweep. Deleted with the target, the account and the user.
- **song_mix** — a mix of the song (docs/mixes.md): a bounce an engineer
  sends the band for feedback, numbered within the song (`version`), with
  a label, the engineer's `notes` (markdown), one audio file in Blob at
  `accounts/<id>/songs/<id>/mixes/<mixId>.<ext>` with the demo's reserve →
  upload → ready lifecycle and MP3 rendition, and `duration_seconds` and
  `peaks` from the browser's decode at upload. Up to `MAX_MIXES_PER_SONG`.
  Deleted with the song and the account (the blobs with the row);
  `uploaded_by` is cleared with the user. A comment with `mix_id` is
  feedback on that mix, kept out of the song's own stream; a share link
  with `mix_id` opens the song on that mix.
- **song.stage** — the stage set in song settings (docs/mixes.md,
  "Phase 2"): `writing`, `arranging`, `mixing` or `finished`, or null to
  read it from what the song holds (`utils/songStage.ts`: finished when
  marked, mixing with a mix, arranging with a stem, writing until then).
  Setting it sets `is_finished` with it. Migration 0084.
- **comment** — a member's comment on a song: title, plain text, an
  optional position (`at`, seconds) that puts it on the comment timeline
  under the stems, and `edited_at` once changed. Anyone in the account may
  post; the author edits and deletes their own, owners and admins delete any.
- **user_doc** / **user_doc_version** — the public documentation at
  `/docs/<slug>` and, with `kind = 'post'`, the blog at `/blog/<slug>`:
  title, slug, sort order, markdown with the same hash-gated versioning as
  song documents (ten revisions kept), and for a post `published_at`
  (null is a draft only system admins see; set once, on first publishing).
  Written by system admins with the shared `MarkdownDocEditor`.
- Projects and songs carry `no_ai`; songs also hold the transcribed notes
  (`notes_json`, `notes_key`, `notes_done_seconds`, `notes_started_at`).
- **share_link** — a viewing code for one private song, one project, one session or one session recording
  (exactly one of `song_id` / `project_id`): note, creator, optional
  `expires_at` and `max_uses`, `uses`, `revoked_at`. Projects and songs carry
  `is_private`.
- **short_link** — an 8-character code for a page on the app with its query
  and hash (`target`, always a path starting with `/`), `kind` (which
  instrument or page), the minter and their account when known, `expires_at`
  (null for a signed-in user's, 90 days for an anonymous one), `hits` and
  `last_hit_at`. Resolved at `/x/<code>` and on the short domain
  (docs/security.md "Short links").
- **audit_log** — a super admin's request inside an account they do not
  belong to: user, account, `METHOD path`. Users carry `is_super_admin`.
- **ai_request** — one call to a model through the AI Gateway: kind, model,
  user, song, the text sent (no audio), the raw reply, the parsed answer or
  the error, duration and tokens. Reviewed on `/admin`.
- **artist** — an account's artist directory (migration 0048): `name`
  (unique within the account, matched case-insensitively when a credit is
  added by name), `kind` (person or group, migration 0051), `email` (a
  solo artist's own; a group's people carry theirs), `sort_name`,
  `website`, `note`.
- **artist_member** — a person in an artist (migration 0050): `name`,
  `role` ("drums"), `email`; the artist's page marks those whose email is
  an account member's and lets an owner or admin invite the others
  (`/[account]/artists/[id]`, members only, since it shows emails).
- **song_credit** — an artist credited on a song in a `role`: performer
  (the artist line under the title; the account's name stands in when there
  is none), composer ("Written by") or producer ("Produced by"); `sort_order` within
  the role, one row per song, artist and role.
- **bug_report** — a signed-in user's bug report (the footer) or feature
  request (`kind`; the Feature Requests page): title, body, the page they
  were on and their browser (captured by the form), `contact_email` when
  they offered one for follow-up, `status` open/complete/closed and
  `closed_at`, the admin's `priority`, `response` and `responded_at`,
  `approved_at` (a feature request shows on the public page once an admin
  approves it; migration 0054, with 0055 approving the requests that existed before) and `flags` (words the profanity check
  found at creation, for the admin's attention). Managed on `/admin`.
- **bug_report_vote** — a signed-in user's thumbs up (+1) or down (−1) on
  a request, one per user and request (migration 0047); open feature
  requests list by the sum on `/feature-requests`.
- **invite_code** — a reusable sign-up code: `account_id` (null for a
  system admin's new-account code, which joins nothing), role, note,
  `max_uses` (null = unlimited), `uses`, optional `expires_at`, `revoked_at`.
- **invitation** — an invitation into an account: email, role, one-time
  token, who sent it, expiry, and when it was accepted or revoked.
- **demo** — a demo recording of the song idea (a phone memo, a rough take):
  one audio file in Blob at `accounts/<id>/songs/<id>/demos/<demoId>.<ext>`,
  with the same reserve → upload → ready lifecycle as a stem but no
  decoding, peaks or renditions. Played and downloaded as uploaded; up to
  `MAX_DEMOS_PER_SONG` per song. The song also carries `written_on` (ISO
  date), edited from song settings; `songwriter` is unused since credits
  and waits to be dropped with `recording.notes`.
- **idea** — an idea from the Idea Recorder (docs/demo-recording.md): a
  title, a markdown note board, who made it, `kind` ("idea", or "loop" for
  one saved from the looper and kept out of the recorder's list until
  exported; docs/looper.md, "Save and Export"), and `instruments`: the drum
  machine's project and the piano's sound and effects as JSON
  (`IdeaInstrumentsDataSchema`), saved by takes and loaded back with
  the idea; null until either was used with it. Ideas are the user's own
  (`created_by`; listed at `/ideas/recorder` across accounts, visible to no
  one else until a take is added to a song); `account_id` is the account
  whose storage the files count against, the current account when the idea
  was made.
- **recording_stem** — one source of a take (docs/demo-recording.md,
  "Takes with sources"): a layer of a loop saved from the looper, kept
  beside the take's mix (the Idea Recorder made these too until 2026-10-07), at
  `accounts/<id>/recordings/<recordingId>/<stemId>.<ext>` in the take's
  store, with a label, sort order, codec and timed duration; added to a
  song they become `stem` rows. Removed with the take.
- **recording** — one take of an idea: an audio file at
  `accounts/<id>/recordings/<recordingId>.<ext>` (the private store when
  configured), numbered within the idea (`take_number`), with an optional
  name (`title`), the maker's star (`favorite`, migration 0129), the timed
  duration (set again after a silence trim), a
  `trim_silence` request from the recorder (migration 0046, cleared once
  done), the codec the browser reported at
  reservation (`codec`: alac, pcm, flac, opus or aac, migration 0042; the
  player asks `canPlayType` about the original before falling back to the
  MP3) and the same MP3 rendition columns as a demo. Adding a take to a song copies the file into a `demo` row of that
  song. (`notes` on this table is empty since migration 0041 moved notes
  to the idea; a later release drops it.)
- **stem** — one audio file in Vercel Blob, plus what the engine learns when it
  decodes it (duration, channels, sample rate, 1024 peaks). This is where plan
  step 2 ("persist peaks") lands.
- **share_link** — plan step 5. A revocable token that grants read access to
  one song without an account. Cheap to add now, so it is in the first
  migration.

- **song_doc_version** — history of the song's markdown documents: the
  shared chart (chords, arrangement), lyrics and notes, told apart by
  `kind`, and each person's private note (`kind` `mynotes` with the owner's
  `user_id`; the shared kinds leave it null). The current text lives on
  `song.chart_markdown` / `lyrics_markdown` / `notes_markdown` and on
  `song_user_note`; a save writes a version row only when the SHA-256
  changes, and the newest ten per document — per `(song, kind)`, or per
  `(song, user)` for a private note — are kept. Text is stored in the row,
  not Blob: a few KB. Read back and restored through `history.remote.ts`
  (`docHistory`, `restoreDocVersion`), which renders the markdown at read
  time; a private note's revisions answer only to their owner. Each version
  in the history panel (`DocHistoryPanel`) also offers **Changes** (2026-10-24):
  what changed since that version, as a line diff of its markdown against the
  document's text as currently saved, which the page passes as the target's
  `current`. `utils/diffLines.ts` diffs by longest common subsequence (a
  changed line reads as removed then added; past 2000 lines a side it marks
  everything removed then added), and `utils/collapseDiffContext.ts` keeps
  two unchanged lines around each change and folds longer runs into "… n
  unchanged lines".

- **song_user_note** — one person's private notepad on a song, the
  `mynotes` document on the song page: `markdown`, its sanitized `html`
  (rendered on save, so a page load renders nothing) and a `version` that
  counts the saves that changed the text, one row per `(song_id, user_id)`.
  Anyone signed in who may view the song keeps one (`data.getUserNote` /
  `saveUserNote` take the user id); nobody else reads it, and it is never
  listed, exported or shared. Its history is in `song_doc_version` like
  the shared documents', scoped to the owner.

- **comment_version** — the text a comment had before an edit replaced it:
  `title`, `body` and the position `at`, written by `data.updateComment`
  before it overwrites them (`created_at` is when that text was replaced,
  `edited_by` who replaced it). The newest ten per comment are kept;
  deleting the comment removes them. Read back and restored through
  `history.remote.ts` (`commentHistory`, `restoreCommentVersion`): a
  restore goes through `updateComment`, so the text it replaces becomes a
  revision in turn.

Not in the first cut, easy to add later: `mix` (saved fader/mute/solo state
per song), stem versions (replicator's `audio_version` pattern), comments.

## Conventions (matching replicator)

- Text primary keys, app-generated with `nanoid` (21 chars). No autoincrement.
- `snake_case` column names, `camelCase` in TypeScript.
- `created_at` / `updated_at` as `integer` with `mode: "timestamp_ms"`,
  defaulting to `unixepoch('subsecond') * 1000`, `updated_at` with
  `$onUpdate`. Shared via a `columns.ts` helper so every table is identical.
- One file per table under `src/lib/server/db/schema/`, barrel in `index.ts`,
  `relations()` declared next to each table.
- An index on every foreign key; composite unique constraints for slugs.
- Picklist columns are `text` with a `$type<...>()` union, values defined in
  one place (`src/lib/val/`), never a SQLite `CHECK`.
- `onDelete: "cascade"` down the ownership chain (account → project → song →
  stem); `"set null"` for "who did this" references to `user`.

## Tables

### user

| column            | type                    | notes                              |
| ----------------- | ----------------------- | ---------------------------------- |
| id                | text PK                 | nanoid                             |
| name              | text not null           |                                    |
| email             | text not null unique    |                                    |
| email_verified    | integer bool, default 0 | Better Auth column                 |
| image             | text null               | Better Auth column (avatar URL)    |
| is_active         | integer bool, default 1 | soft-disable without deleting rows |
| dashboard_seen_at | timestamp_ms null       | the last dashboard visit (step 5)  |
| last_active_at    | timestamp_ms null       | last use, to the hour (auth.md)    |
| created_at        | timestamp_ms            |                                    |
| updated_at        | timestamp_ms            |                                    |

### account

| column              | type                 | notes                                                                              |
| ------------------- | -------------------- | ---------------------------------------------------------------------------------- |
| id                  | text PK              | nanoid; also the top-level Blob folder (see below)                                 |
| name                | text not null        |                                                                                    |
| slug                | text not null unique | URL-safe, for `/a/<slug>/…` routes                                                 |
| status              | text, default active | `active` \| `suspended`                                                            |
| storage_limit_bytes | integer null         | null = unlimited; enforced at token issue time                                     |
| plan                | text, default free   | subscription tier; only `free` today (docs/billing.md)                             |
| lifetime_free       | integer bool, def. 1 | never a base subscription cost                                                     |
| is_founder          | integer bool, def. 0 | never charged, unlimited data, every feature; first 20 accounts, then super admins |
| calendar_token      | text unique          | the ICS feed's token (`/cal/<token>.ics`), made on demand (2026-10-28)             |
| created_at          | timestamp_ms         |                                                                                    |
| updated_at          | timestamp_ms         |                                                                                    |

### account_member

| column      | type                        | notes                                                                  |
| ----------- | --------------------------- | ---------------------------------------------------------------------- |
| id          | text PK                     |                                                                        |
| account_id  | text FK → account (cascade) |                                                                        |
| user_id     | text FK → user (cascade)    |                                                                        |
| role        | text, default member        | `owner` \| `admin` \| `member` (viewers live on projects)              |
| phone       | text not null default ''    | the member's profile in this account (docs/band-plan.md phase 5); 0114 |
| instruments | text not null default ''    | free text, "guitar, vocals"; 0114                                      |
| notes       | text not null default ''    | 0114                                                                   |
| created_at  | timestamp_ms                |                                                                        |
| updated_at  | timestamp_ms                |                                                                        |

Indexes: `(user_id)`, `(account_id)`, unique `(user_id, account_id)`.
The profile columns are the account's view of the member (the Members
page, `/[account]/members`), set by the member or an admin
(`updateMemberProfile`, memberProfiles.remote.ts); they go with the
membership.

### project

| column      | type                        | notes                              |
| ----------- | --------------------------- | ---------------------------------- |
| id          | text PK                     |                                    |
| account_id  | text FK → account (cascade) |                                    |
| name        | text not null               |                                    |
| slug        | text not null               | unique with `account_id`           |
| description | text, default ""            |                                    |
| status      | text, default active        | `active` \| `archived`             |
| archived_at | timestamp_ms null           |                                    |
| sort_order  | integer, default 0          | manual ordering inside the account |
| created_by  | text FK → user (set null)   |                                    |
| created_at  | timestamp_ms                |                                    |
| updated_at  | timestamp_ms                |                                    |

Indexes: `(account_id)`, unique `(account_id, slug)`.

### song

| column           | type                        | notes                                                                                                                                                                                                                                       |
| ---------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| id               | text PK                     |                                                                                                                                                                                                                                             |
| account_id       | text FK → account (cascade) | denormalized from project for scoping                                                                                                                                                                                                       |
| project_id       | text FK → project (cascade) |                                                                                                                                                                                                                                             |
| title            | text not null               | what the user typed; today we derive it from slug                                                                                                                                                                                           |
| slug             | text not null               | unique with `project_id`                                                                                                                                                                                                                    |
| bpm              | real null                   |                                                                                                                                                                                                                                             |
| musical_key      | text null                   | "D", "F#m"; free text for now                                                                                                                                                                                                               |
| duration_seconds | real null                   | longest stem; updated when stems change                                                                                                                                                                                                     |
| description      | text, default ""            | optional free text shown under the title                                                                                                                                                                                                    |
| chart_markdown   | text, default ""            | current chart; history in song_doc_version                                                                                                                                                                                                  |
| chart_hash       | text null                   | SHA-256 of chart_markdown                                                                                                                                                                                                                   |
| chart_timing     | text (JSON) null            | @barmark/sync timing map for chart_markdown (when each played bar starts in the mix; `source` detected or aligned), hashed to the chart; cleared when an edit changes the hash (docs/audio-engine.md "The chart built from the detections") |
| chart_confidence | text (JSON) null            | the builder's confidence per bar and slot (experimental shape); with chart_timing                                                                                                                                                           |
| use_chart_timing | integer (bool), default 0   | the player's grid follows chart_timing (readout, click, sections, draft); off by default, set in the Tempo & key tab; cleared with the map                                                                                                  |
| chart_version    | integer, default 0          | number of the current version; 0 = never saved                                                                                                                                                                                              |
| lyrics_markdown  | text, default ""            | lyrics document; history in song_doc_version                                                                                                                                                                                                |
| lyrics_hash      | text null                   |                                                                                                                                                                                                                                             |
| lyrics_version   | integer, default 0          |                                                                                                                                                                                                                                             |
| status           | text, default active        | `active` \| `archived`                                                                                                                                                                                                                      |
| is_finished      | integer bool, default 0     | done: filed under "Finished Songs" (any member)                                                                                                                                                                                             |
| sort_order       | integer, default 0          | inside the project                                                                                                                                                                                                                          |
| created_by       | text FK → user (set null)   |                                                                                                                                                                                                                                             |
| created_at       | timestamp_ms                |                                                                                                                                                                                                                                             |
| updated_at       | timestamp_ms                |                                                                                                                                                                                                                                             |

Indexes: `(account_id)`, `(project_id)`, unique `(project_id, slug)`.

### stem

| column           | type                        | notes                                                        |
| ---------------- | --------------------------- | ------------------------------------------------------------ |
| id               | text PK                     | used in the Blob pathname, so renames never move files       |
| account_id       | text FK → account (cascade) |                                                              |
| song_id          | text FK → song (cascade)    |                                                              |
| label            | text not null               | "Bass DI"; defaults to the filename minus extension          |
| sort_order       | integer, default 0          | row order in the player                                      |
| gain             | real, default 1             | the default mix: this stem's fader, 0..1.25; members save it |
| status           | text, default uploading     | `uploading` \| `ready` \| `failed` (see upload flow)         |
| url              | text not null               | Blob URL                                                     |
| pathname         | text not null unique        | Blob pathname                                                |
| filename         | text not null               | original name from the browser                               |
| content_type     | text not null               |                                                              |
| size_bytes       | integer not null            |                                                              |
| duration_seconds | real null                   | filled after the browser decodes it                          |
| channels         | integer null                | 1 mono, 2 stereo                                             |
| sample_rate      | integer null                | of the file, not the 32 kHz context                          |
| peaks            | text json null              | `number[]` of 1024 values 0..1, from `peaks.ts` (~8 KB/row)  |
| uploaded_by      | text FK → user (set null)   |                                                              |
| created_at       | timestamp_ms                |                                                              |
| updated_at       | timestamp_ms                |                                                              |

Indexes: `(song_id, sort_order)`, `(account_id)`.

### song_pdf (`songFile`, `song.files`, `project.files`)

A file attached to a project and, optionally, to one of its songs
(docs/uploads-and-blob.md, "Attachments"): a PDF, an image, an audio file,
a text file, a MIDI file or anything else, one file in Blob with a
thumbnail the browser rendered (a PDF's first page) and a permanent link.
`project_id` is always set; `song_id` is null for a file of the project
itself (the project page's library) and moves with `attachFile`, the blob
staying put. The table keeps the name it had when it held PDFs alone
(until 2026-10-06); the schema file is `songFile.ts`.

| column                 | type                           | notes                                                                                                                                        |
| ---------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| id                     | text PK                        |                                                                                                                                              |
| account_id             | text FK → account (cascade)    |                                                                                                                                              |
| project_id             | text FK → project (cascade)    | indexed; backfilled from the song for the rows before 2026-10-06                                                                             |
| song_id                | text FK → song (cascade), null | indexed; null for a project-level file                                                                                                       |
| kind                   | text not null default 'pdf'    | pdf / image / audio / text / midi / other, by extension (`fileKindOf`)                                                                       |
| title                  | text not null default ''       | the filename minus its extension to begin with                                                                                               |
| description            | text not null default ''       |                                                                                                                                              |
| status                 | text                           | uploading / ready / failed                                                                                                                   |
| url, pathname          | text                           | `accounts/<a>/songs/<s>/files/<id>.<ext>` or `accounts/<a>/projects/<p>/files/<id>.<ext>` (`/pdfs/<id>.pdf` before 2026-10-06)               |
| filename               | text                           |                                                                                                                                              |
| size_bytes             | integer                        | counts toward the account's storage                                                                                                          |
| page_count             | integer null                   | a PDF's, as pdf.js read it in the browser                                                                                                    |
| is_notation            | boolean not null default 0     | a score (PDF or image): listed on the Chart tab's notation view too; always 0 at the project level                                           |
| chart_read             | text                           | a score's per-measure read as the model wrote it or a member corrected it (docs/audio-engine.md "The chart read is stored"); null until read |
| chart_read_edited      | boolean not null default 0     | the read above is a member's correction, which no model read overwrites                                                                      |
| thumbnail_url          | text null                      | `<id>.thumb-<stamp>.webp` beside the file                                                                                                    |
| thumbnail_pathname     | text null                      |                                                                                                                                              |
| share_code             | text not null unique           | nanoid(16); the permanent link is `/f/<code>`                                                                                                |
| uploaded_by            | text FK → user (set null)      |                                                                                                                                              |
| created_at, updated_at | timestamp_ms                   |                                                                                                                                              |

### recording_session (`recordingSession`, `account.recordingSessions`)

A session (docs/uploads-and-blob.md, "Sessions"): one practice or one
show, which the recordings of that evening belong to. Named by the band or,
with no name, called after its place and day (`sessionDisplayName`). It
starts on a calendar day and may run into the next (a show past midnight),
never further. Not `session`: Better Auth's sign-in sessions have that
table. Members only, at `/[account]/sessions`.

| column                 | type                        | notes                                                               |
| ---------------------- | --------------------------- | ------------------------------------------------------------------- |
| id                     | text PK                     |                                                                     |
| account_id             | text FK → account (cascade) | indexed, and with starts_on                                         |
| kind                   | text not null               | practice / show (`SESSION_KINDS`)                                   |
| name                   | text not null default ''    | '' means "place · day"                                              |
| starts_on              | text not null               | `YYYY-MM-DD`                                                        |
| place                  | text not null default ''    | the rehearsal room, the venue                                       |
| notes                  | text not null default ''    |                                                                     |
| event_id               | text FK → event (set null)  | indexed; the show or practice it is the tape of (docs/band-plan.md) |
| created_by             | text FK → user (set null)   | indexed                                                             |
| created_at, updated_at | timestamp_ms                |                                                                     |

### session_recording (`sessionRecording`, `recordingSession.recordings`)

One recording of a session: an audio file in Blob that a member uploaded,
with its own day (the file's modification time as the uploader's browser
read it, so the recorder's clock and not the upload's), which may be the
session's day or the day after. Same lifecycle as a demo, with the same
MP3 rendition for playback and the session's zip. Migration 0089 made the
table's rows into sessions (one per account, kind, day and place) and
0090 dropped the columns that moved.

| column                 | type                                  | notes                                                         |
| ---------------------- | ------------------------------------- | ------------------------------------------------------------- |
| id                     | text PK                               |                                                               |
| account_id             | text FK → account (cascade)           | indexed, and with recorded_on                                 |
| session_id             | text → recording_session              | indexed                                                       |
| title                  | text not null default ''              | the filename minus its extension to begin with                |
| recorded_on            | text not null                         | `YYYY-MM-DD`                                                  |
| sort_order             | integer not null default 0            | the band's order within the session (0106); ties by day, time |
| notes                  | text not null default ''              |                                                               |
| source                 | text not null default ''              | the input source ("Room mic"), 0093                           |
| song_id                | text FK → song (set null) null        | the song it records, when one; indexed (0094)                 |
| is_public              | integer bool not null default false   | anyone with the page's address may listen and download (0101) |
| spectrum               | text JSON number[] null               | level per octave band of the MP3, for the Auto EQ (0102)      |
| spectrum_started_at    | integer ms null                       | the measurement's lock, as peaks_started_at (0102)            |
| status                 | text                                  | uploading / ready (a failed upload's row is removed)          |
| url, pathname          | text                                  | `accounts/<a>/sessions/<id>.<ext>`                            |
| filename, content_type | text                                  | the demo formats (`demoContentType`)                          |
| size_bytes             | integer                               | counts toward the account's storage                           |
| playback_*             | status, url, pathname, bytes, started | the MP3, as a demo's                                          |
| uploaded_by            | text FK → user (set null)             | indexed                                                       |
| created_at, updated_at | timestamp_ms                          |                                                               |
| duration_seconds       | real null                             | the MP3's length, measured in the jobs function (0092)        |
| peaks                  | text (JSON) null                      | 1024 max-abs values in 0..1 of the MP3; null until measured   |
| peaks_started_at       | timestamp_ms null                     | the claim on measuring, as playback_started_at                |

### session_comment (`sessionComment`, `sessionRecording.comments`)

A comment on a session's recording (docs/uploads-and-blob.md, "Sessions
review"): the song comment's shape under a recording. Migration 0092.

| column                 | type                                  | notes                      |
| ---------------------- | ------------------------------------- | -------------------------- |
| id                     | text PK                               |                            |
| account_id             | text FK → account (cascade)           | indexed                    |
| recording_id           | text FK → session_recording (cascade) | indexed with created_at    |
| user_id                | text FK → user (cascade)              | indexed; the author        |
| title, body            | text not null                         |                            |
| at                     | real null                             | seconds into the recording |
| edited_at              | timestamp_ms null                     |                            |
| created_at, updated_at | timestamp_ms                          |                            |

### session_chat_message, session_chat_read

A session's chat (docs/chat.md, "Sessions"): `chat_message` and
`chat_read` under a `recording_session` instead of a song, column for
column (`session_id` in place of `song_id`). Migration 0092.

### chat_attachment

A file on a chat message (docs/chat.md, "Attachments"), or one uploaded
and not yet sent (`message_id` and `session_message_id` both null; the
uploader's own, swept a day later). Under a song's chat (`song_id`) or a
session's (`session_id`), one of them. The reserve → upload → ready
lifecycle of an attachment, with a thumbnail for an image or a PDF and a
share code for `/f/<code>`. At most `MAX_CHAT_ATTACHMENTS` (10) a
message. Goes with its message (deleted with the message, its blobs
too), the song or session, the account and the author (cascade.ts).
Migration 0115.

| column                            | type                                     | notes                                                      |
| --------------------------------- | ---------------------------------------- | ---------------------------------------------------------- |
| id                                | text PK                                  |                                                            |
| account_id                        | text FK → account (cascade)              | indexed                                                    |
| song_id                           | text FK → song (cascade)                 | indexed; the song's chat, or null                          |
| session_id                        | text FK → recording_session (cascade)    | indexed; the session's chat, or null                       |
| message_id                        | text FK → chat_message (cascade)         | indexed; null while pending                                |
| session_message_id                | text FK → session_chat_message (cascade) | indexed; null while pending                                |
| kind                              | text not null                            | `FileKind` by the extension                                |
| status, url, pathname             | text                                     | uploading / ready / failed; `accounts/<a>/chat/<id>.<ext>` |
| filename, size_bytes              | text, integer                            |                                                            |
| content_type                      | text not null                            | from the extension                                         |
| width, height                     | integer                                  | an image's size as the browser measured it                 |
| thumbnail_url, thumbnail_pathname | text                                     | null without one                                           |
| share_code                        | text unique                              | `/f/<code>`                                                |
| uploaded_by                       | text FK → user (set null)                | indexed                                                    |
| created_at, updated_at            | timestamp_ms                             |                                                            |

### song_notation

A notation file attached to a song (docs/uploads-and-blob.md, "Notation
files"): MusicXML, compressed or not, in Blob, with a first-page thumbnail
Verovio rendered in the browser and a permanent link. `song_pdf`'s shape
plus the format.

| column                 | type                        | notes                                                                        |
| ---------------------- | --------------------------- | ---------------------------------------------------------------------------- |
| id                     | text PK                     |                                                                              |
| account_id             | text FK → account (cascade) |                                                                              |
| song_id                | text FK → song (cascade)    |                                                                              |
| title                  | text not null default ''    | the filename minus its extension to begin with                               |
| description            | text not null default ''    |                                                                              |
| format                 | text not null               | `mxl` (compressed) \| `musicxml` (`.musicxml` or `.xml`)                     |
| status                 | text                        | uploading / ready / failed                                                   |
| url, pathname          | text                        | `accounts/<a>/songs/<s>/notation/<id>.<ext>`                                 |
| filename               | text                        |                                                                              |
| content_type           | text not null               | the MusicXML type the format calls for                                       |
| size_bytes             | integer                     | counts toward the account's storage                                          |
| page_count             | integer null                | as Verovio laid it out in the browser                                        |
| thumbnail_url          | text null                   | `<id>.thumb-<stamp>.webp` beside the file                                    |
| thumbnail_pathname     | text null                   |                                                                              |
| pdf_url, pdf_pathname  | text null                   | the score engraved as a PDF by the jobs function, `<id>.pdf` beside the file |
| pdf_status             | text null                   | null until ready; pending / ready / failed                                   |
| share_code             | text not null unique        | nanoid(16); the permanent link is `/f/<code>`                                |
| uploaded_by            | text FK → user (set null)   |                                                                              |
| created_at, updated_at | timestamp_ms                |                                                                              |

### song_doc_version

| column         | type                      | notes                                                        |
| -------------- | ------------------------- | ------------------------------------------------------------ |
| id             | text PK                   |                                                              |
| song_id        | text FK → song (cascade)  |                                                              |
| kind           | text not null             | `chart` \| `lyrics` \| `notes` \| `mynotes`                  |
| user_id        | text FK → user (set null) | the owner of a `mynotes` revision; null for the shared kinds |
| version_number | integer not null          | 1, 2, 3… per song and kind (per song and user for `mynotes`) |
| markdown       | text not null             | full text of that revision                                   |
| content_hash   | text not null             |                                                              |
| created_by     | text FK → user (set null) |                                                              |
| created_at     | timestamp_ms              |                                                              |
| updated_at     | timestamp_ms              |                                                              |

Indexes: `(song_id, kind, version_number)`, `user_id`. Deleting the song
removes the rows; deleting a user removes their `mynotes` revisions and
clears `created_by` on the rest (`cascade.ts`).

### comment_version

| column                 | type                        | notes                                    |
| ---------------------- | --------------------------- | ---------------------------------------- |
| id                     | text PK                     |                                          |
| comment_id             | text FK → comment (cascade) |                                          |
| title                  | text not null               | the comment's title before the edit      |
| body                   | text not null               | its text before the edit                 |
| at                     | real null                   | its position (seconds) before the edit   |
| edited_by              | text FK → user (set null)   | who replaced this text                   |
| created_at, updated_at | timestamp_ms                | `created_at`: when the text was replaced |

Indexes: `(comment_id, created_at)`, `edited_by`. The newest ten per comment
are kept (`data.updateComment`); the comment's deletion removes them.

### song_user_note

| column                 | type                      | notes                                      |
| ---------------------- | ------------------------- | ------------------------------------------ |
| id                     | text PK                   |                                            |
| account_id             | text FK → account         | denormalized from the song                 |
| song_id                | text FK → song (cascade)  |                                            |
| user_id                | text FK → user (cascade)  | the note's only reader                     |
| markdown               | text not null, default "" | the person's private note                  |
| html                   | text not null, default "" | `renderMarkdown(markdown)`, stored on save |
| version                | integer not null, 0       | counts saves that changed the text         |
| created_at, updated_at | timestamp_ms              |                                            |

Unique `(song_id, user_id)`; indexes on `account_id`, `song_id`, `user_id`.
Deleting the song or the user removes the rows (`cascade.ts`).

### dashboard_pin

| column                 | type                     | notes                               |
| ---------------------- | ------------------------ | ----------------------------------- |
| user_id                | text FK → user (cascade) | the pin's owner                     |
| kind                   | text not null            | song, project, session or setList   |
| target_id              | text not null            | the pinned thing's id               |
| account_id             | text FK → account        | the target's account, for the sweep |
| created_at, updated_at | timestamp_ms             |                                     |

Primary key `(user_id, kind, target_id)`; indexes on `target_id` and
`account_id`. Deleting the target, the account or the user removes the
rows (`cascade.ts`); a pin of something the person may no longer open
stays as a row and is left out of the page.

### set_list (`setList`, `account.setLists`)

| column                 | type                        | notes                                   |
| ---------------------- | --------------------------- | --------------------------------------- |
| id                     | text PK                     |                                         |
| account_id             | text FK → account (cascade) |                                         |
| title                  | text not null               |                                         |
| notes                  | text not null default ''    | markdown: the plan as a whole           |
| created_by             | text FK → user (set null)   |                                         |
| created_at, updated_at | timestamp_ms                | updated_at moves when a row changes too |

A set list (docs/band-plan.md, phase 1, migration 0105): an ordered list
of what to play, the account's, one body (a show with two sets attaches
two). Deleted with its rows and its share links (`deleteSetListRows`), and
with the account. Members see every set list of the account; a share link
(`share_link.set_list_id`) opens its show view to a visitor.

### set_list_item (`setListItem`, `setList.items`)

| column                 | type                           | notes                                                |
| ---------------------- | ------------------------------ | ---------------------------------------------------- |
| id                     | text PK                        |                                                      |
| set_list_id            | text FK → set_list (cascade)   |                                                      |
| song_id                | text FK → song (set null) null | a song of the account, or null for free text         |
| title                  | text not null default ''       | the song's title when added; the row's own otherwise |
| note                   | text not null default ''       | tonight's key, who counts in, the segue              |
| sort_order             | integer not null default 0     |                                                      |
| created_at, updated_at | timestamp_ms                   |                                                      |

A song's row shows the song's current title while the song is active and
keeps `title` for when the song is gone: the song's deletion clears
`song_id` and leaves the row as free text (`cascade.ts`). At most
`MAX_SET_LIST_ITEMS` (200) rows a set list.

### event (`event`, `account.events`)

A show or a practice on the band's calendar (docs/band-plan.md, phase 2):
separate from `recording_session`, which is the tape of an evening and
points at its event through `recording_session.event_id`. Times are local
wall-clock strings with no time zone: a band plays where it is, and a time
on a poster is the venue's. Members only, at `/[account]/shows`,
`/[account]/practices` and `/[account]/events/[id]`. The books (tickets,
attendance, the deal, the promoter, the take) are columns since 0113
(2026-11-07, phase 4), the payouts `event_payout` rows; the public blurb,
`is_public` and `slug` come with a later phase.

| column                     | type                            | notes                                                                                 |
| -------------------------- | ------------------------------- | ------------------------------------------------------------------------------------- |
| id                         | text PK                         |                                                                                       |
| account_id                 | text FK → account (cascade)     | indexed, and with starts_on                                                           |
| kind                       | text not null                   | show / practice (`EVENT_KINDS`)                                                       |
| title                      | text not null default ''        | the billing; '' means the venue and day                                               |
| status                     | text not null default 'planned' | planned / confirmed / played / canceled (`EVENT_STATUSES`)                            |
| starts_on                  | text not null                   | `YYYY-MM-DD`                                                                          |
| starts_at, ends_at         | text not null default ''        | `HH:MM` or ''                                                                         |
| load_in_at, sound_check_at | text not null default ''        | `HH:MM` or ''                                                                         |
| venue_id                   | text FK → venue (set null)      | indexed; since 0109 (2026-10-28), see `venue`                                         |
| venue, address, city       | text not null default ''        | legacy since 0109: backfilled into `venue`, no longer written                         |
| map_url                    | text not null default ''        | legacy since 0109                                                                     |
| venue_notes                | text not null default ''        | legacy since 0109: now `account_venue.notes`                                          |
| notes                      | text not null default ''        | markdown, members only: the plan, then how it went                                    |
| ticket_price               | text not null default ''        | free text ("$10 adv / $12 door"); 0113                                                |
| ticket_url                 | text not null default ''        | where to buy; 0113                                                                    |
| tickets_sold, attendance   | integer                         | null when not known; 0113                                                             |
| deal, promoter             | text not null default ''        | "80/20 after the first $300"; 0113                                                    |
| promoter_contact           | text not null default ''        | 0113                                                                                  |
| promoter_contact_id        | text FK → contact (set null)    | indexed; the promoter from the directory, the text columns the one-off fallback; 0114 |
| take_cents                 | integer                         | what the band took home, in the account's currency; 0113                              |
| created_by                 | text FK → user (set null)       | indexed                                                                               |
| created_at, updated_at     | timestamp_ms                    |                                                                                       |

Deleting an event removes its `event_set` and `event_payout` rows and
clears `recording_session.event_id` on its tapes (`cascade.ts`); the
sessions stay. At most `MAX_EVENTS_PER_ACCOUNT` (2000) an account.

### event_payout (`eventPayout`, `event.payouts`)

One payout of a show's take (docs/band-plan.md, phase 4): a member
(`user_id`, set null when the user goes, the name kept in `name`) or a
name ("Gas", a hired player), an amount in cents in the account's
currency (`account.currency`, ISO 4217, "USD" by default), a note, in
`sort_order`. At most `MAX_EVENT_PAYOUTS` (40) a show. Written by
`addEventPayout` / `updateEventPayout` / `removeEventPayout`
(events.remote.ts); the sum and what is left of the take are computed on
the page.

| column                 | type                        | notes                             |
| ---------------------- | --------------------------- | --------------------------------- |
| id                     | text PK                     |                                   |
| account_id             | text FK → account (cascade) | indexed                           |
| event_id               | text FK → event (cascade)   | indexed                           |
| user_id                | text FK → user (set null)   | indexed; the member paid, or null |
| name                   | text not null default ''    | who, when not a member            |
| amount_cents           | integer not null            |                                   |
| note                   | text not null default ''    |                                   |
| sort_order             | integer not null default 0  |                                   |
| created_at, updated_at | timestamp_ms                |                                   |

### contact (`contact`, `account.contacts`)

The band's directory of people who are not members (docs/band-plan.md,
phase 5): promoters, booking agents, sound engineers. The account's own;
a show's `promoter_contact_id` points at one. At most
`MAX_CONTACTS_PER_ACCOUNT` (500) an account; names may repeat. Deleting
one clears `event.promoter_contact_id` on the account's events first
(`deleteContact`; Turso enforces no foreign keys), the shows keep their
one-off text.

| column                 | type                        | notes                                  |
| ---------------------- | --------------------------- | -------------------------------------- |
| id                     | text PK                     |                                        |
| account_id             | text FK → account (cascade) | indexed                                |
| name                   | text not null               |                                        |
| role                   | text not null default ''    | free text: "Promoter", "Booking agent" |
| phone, email, address  | text not null default ''    |                                        |
| notes                  | text not null default ''    |                                        |
| created_by             | text FK → user (set null)   | indexed                                |
| created_at, updated_at | timestamp_ms                |                                        |

### event_set (`eventSet`, `event.sets`)

| column                 | type                         | notes             |
| ---------------------- | ---------------------------- | ----------------- |
| id                     | text PK                      |                   |
| event_id               | text FK → event (cascade)    | indexed           |
| set_list_id            | text FK → set_list (cascade) | indexed           |
| label                  | text not null default ''     | "Set 1", "Encore" |
| sort_order             | integer not null default 0   |                   |
| created_at, updated_at | timestamp_ms                 |                   |

The sets an event plays, in order: a set list attached to the show (the
same set list may be attached twice under two labels). A set list's
deletion removes its rows here; at most `MAX_EVENT_SETS` (20) an event.

### venue (`venue`, global)

| column                 | type                      | notes                                                   |
| ---------------------- | ------------------------- | ------------------------------------------------------- |
| id                     | text PK                   |                                                         |
| name                   | text not null             | indexed; name + city unique in code, case-insensitively |
| address, city          | text not null default ''  |                                                         |
| map_url                | text not null default ''  | https; '' = a map search of the address at render time  |
| website_url            | text not null default ''  | https                                                   |
| created_by, updated_by | text FK → user (set null) | indexed; any signed-in user may correct the facts       |
| created_at, updated_at | timestamp_ms              |                                                         |

A physical place, shared by every band on Stem Shovel (Kevin,
2026-10-28: two bands never enter the same venue twice), so it has no
`account_id`. What is a band's own about a venue sits on `account_venue`.
Found by `searchVenues` (name or city), created through `createVenue`
(which reuses a same-named venue in that city). Nothing deletes a venue
yet.

### account_venue (`accountVenue`, `account.venues`, `venue.accounts`)

| column                 | type                        | notes                                                  |
| ---------------------- | --------------------------- | ------------------------------------------------------ |
| id                     | text PK                     |                                                        |
| account_id             | text FK → account (cascade) | indexed; (account_id, venue_id) unique                 |
| venue_id               | text FK → venue (cascade)   | indexed                                                |
| notes                  | text not null default ''    | the band's: parking, the back door, the house engineer |
| contact                | text not null default ''    | the band's contact at the venue (free text)            |
| created_at, updated_at | timestamp_ms                |                                                        |

The venue is on this account's list (the Venues page, the picker on a
show), with the band's own notes and contact. Created when a venue is
picked for an event, found and added, or created; removed by
`unlinkVenue` only while no event of the account uses the venue. At most
`MAX_ACCOUNT_VENUES` (500) an account. `event.venue_id` (FK venue, set
null, indexed) points a show or practice at its venue; the event's
`venue`, `address`, `city`, `map_url` and `venue_notes` text columns are
legacy since migration 0109 (backfilled into venues and links, shown
only for an event with no venue, no longer written).

### practice_location (`practiceLocation`, `account.practiceLocations`)

| column                 | type                        | notes                                          |
| ---------------------- | --------------------------- | ---------------------------------------------- |
| id                     | text PK                     |                                                |
| account_id             | text FK → account (cascade) | indexed; (account_id, name) indexed            |
| name                   | text not null               | unique per account in code, case-insensitively |
| address, notes         | text not null default ''    |                                                |
| created_by             | text FK → user (set null)   | indexed                                        |
| created_at, updated_at | timestamp_ms                |                                                |

Where the band rehearses (Kevin, 2026-10-28: practices do not use the
shared venues). The account's own, picked on a practice through
`event.location_id` (FK, set null, indexed) and reused; deleted only while
no practice references it. At most `MAX_PRACTICE_LOCATIONS_PER_ACCOUNT`
(200). A show never has a location and a practice never a venue: the
data layer nulls the other.

### event_file (`eventFile`, `event.files`)

| column                            | type                              | notes                                                                         |
| --------------------------------- | --------------------------------- | ----------------------------------------------------------------------------- |
| id                                | text PK                           |                                                                               |
| account_id                        | text FK → account (cascade)       | indexed                                                                       |
| event_id                          | text FK → event (cascade)         | nullable (a poster kept without a show, later); indexed, and (event_id, kind) |
| kind                              | text not null                     | `poster` (one ready per event; a new one replaces it) or `photo`              |
| status                            | text not null default 'uploading' | `StemStatus`, the attachments' lifecycle                                      |
| url, pathname                     | text not null                     | pathname unique: `accounts/<a>/events/<e>/files/<id>.<ext>`                   |
| filename, content_type            | text not null                     | the type from the extension (`fileFormats.ts`)                                |
| size_bytes                        | integer not null                  | counts toward the account's storage                                           |
| width, height                     | integer                           | the browser measured the image                                                |
| caption                           | text not null default ''          | a photo's caption                                                             |
| sort_order                        | integer not null default 0        |                                                                               |
| thumbnail_url, thumbnail_pathname | text                              | a WebP or PNG the browser rendered (a PDF's first page)                       |
| share_code                        | text not null unique              | `/f/<code>`, the permanent address                                            |
| uploaded_by                       | text FK → user (set null)         | indexed                                                                       |
| created_at, updated_at            | timestamp_ms                      |                                                                               |

A show's poster (a PDF or an image, `EVENT_POSTER_FILE_KINDS`) and its
photos (images, at most `MAX_EVENT_PHOTOS` = 200 an event), reserved by
`POST /api/events/[id]/files`, uploaded to Blob from the browser and
confirmed by `POST /api/event-files/[id]/ready`, which checks the first
bytes (docs/uploads-and-blob.md, "Event files"). Deleting the event or
the account removes the rows and their blobs (`cascade.ts`); a user's
deletion nulls `uploaded_by`. Added 2026-10-28 (migration 0108).

### share_link

| column       | type                          | notes                               |
| ------------ | ----------------------------- | ----------------------------------- |
| id           | text PK                       |                                     |
| song_id      | text FK → song (cascade)      | exactly one of the five targets     |
| project_id   | text FK → project             | opens every song in it              |
| recording_id | text FK → session_recording   | one session recording's page        |
| session_id   | text FK → recording_session   | a whole session's page (0103)       |
| set_list_id  | text FK → set_list (cascade)  | a set list's show view (0105)       |
| mix_id       | text FK → song_mix (set null) | a song link that opens on a mix     |
| token        | text not null unique          | nanoid(32); the URL is `/s/<token>` |
| expires_at   | timestamp_ms null             | null = never                        |
| revoked_at   | timestamp_ms null             |                                     |
| created_by   | text FK → user (set null)     |                                     |
| created_at   | timestamp_ms                  |                                     |

### short_link

| column      | type                         | notes                                                                      |
| ----------- | ---------------------------- | -------------------------------------------------------------------------- |
| id          | text PK                      |                                                                            |
| code        | text not null unique         | 8 from `SHORT_LINK_ALPHABET` (no 0/O/1/l/I); `/x/<code>`, `shvl.me/<code>` |
| target      | text not null                | path + query + hash on the app, ≤ 4000, starts with a single `/`           |
| kind        | text not null                | `chord-player`, `drum-machine`, `piano`, `song`, `project`, `other`        |
| created_by  | text FK → user (set null)    | null = minted signed out                                                   |
| account_id  | text FK → account (set null) | a song's or project's account when the minter belongs to it                |
| expires_at  | timestamp_ms null            | null = never (signed in); 90 days for an anonymous link, then purged       |
| hits        | integer not null default 0   | arrivals, counted after the redirect                                       |
| last_hit_at | timestamp_ms null            |                                                                            |
| created_at  | timestamp_ms                 |                                                                            |
| updated_at  | timestamp_ms                 | also moves with each hit                                                   |

Indexes on `created_by`, `account_id` and `expires_at` (the purge). The
cascade clears `created_by` when a user goes and `account_id` when an
account goes; the row and its code stay. `src/lib/server/shortLinks.ts`
mints, resolves and purges; `src/lib/remote/shortLinks.remote.ts` is the
command the share buttons call.

### slug_alias

An address an account, a project or a song used to have. Renaming one so
that its slug changes writes the old slug here (`kind`, `scope_id` = the
account for a project, the project for a song, "" for an account; `slug`;
`target_id`), and the `[account]`, `[project]` and `[song]` loaders fall
back to it when a slug is not live, answering a 308 to the current address
with the query string kept (`src/lib/server/slugAlias.ts`,
`src/lib/utils/renamedPathname.ts`). The live slug always wins: creating
or renaming onto a slug deletes its alias, which is what stops a rename
and its reversal from redirecting in a circle, and `renamedPathname`
answers null (a 404, not a redirect) should an alias ever name the slug
its target has. An account's old slugs stay reserved: no new account can
take one and another account cannot rename onto it. Share links have their
own address, `/s/<code>`, that redirects to the page the code belongs to,
so they survive renames too. Unique `(kind, scope_id, slug)`, index on
`target_id`; the cascade removes a deleted thing's aliases.

### drum_kit

A custom drum kit (docs/drum-machine.md, "Custom kits"): a name over a set
of one-shot samples. An account's when `account_id` is set (its editors
make and keep it, its members play it); the site's when null (a system
admin's, played by everyone).

| column                 | type                        | notes                 |
| ---------------------- | --------------------------- | --------------------- |
| id                     | text PK (nanoid)            |                       |
| account_id             | text FK → account (cascade) | null = the site's kit |
| created_by             | text FK → user (set null)   |                       |
| name                   | text                        |                       |
| created_at, updated_at | timestamp_ms                |                       |

### drum_sample

One voice's file in a custom kit, with a demo's reserve → upload → ready
lifecycle; a replacement is a new row, and the old row and file go once
it is ready. An account kit's samples count against the account's storage.

| column                 | type                         | notes                                    |
| ---------------------- | ---------------------------- | ---------------------------------------- |
| id                     | text PK (nanoid)             |                                          |
| kit_id                 | text FK → drum_kit (cascade) |                                          |
| account_id             | text FK → account (cascade)  | null for a site kit's sample             |
| voice                  | text                         | a `DrumVoiceId` (kick, snare, …)         |
| status                 | text                         | uploading, ready, failed                 |
| url, pathname          | text                         | `accounts/<id>/kits/…` or `site/kits/…`  |
| filename, content_type | text                         |                                          |
| size_bytes             | integer                      |                                          |
| uploaded_by            | text FK → user (set null)    |                                          |
| source                 | text                         | provenance, free text (a URL, a license) |
| created_at, updated_at | timestamp_ms                 |                                          |

### beat

A saved drum-machine beat (docs/drum-machine.md, Phase 3): the project as
JSON (the share-link model, its version inside) in an account's library,
seen by every member and kept by its editors. Optionally a song's.

| column                 | type                        | notes                          |
| ---------------------- | --------------------------- | ------------------------------ |
| id                     | text PK (nanoid)            |                                |
| account_id             | text FK → account (cascade) | scope                          |
| created_by             | text FK → user (set null)   |                                |
| song_id                | text FK → song (set null)   | "the demo's beat", optional    |
| name                   | text                        |                                |
| data                   | text (JSON, `DrumProject`)  | validated by DrumProjectSchema |
| created_at, updated_at | timestamp_ms                |                                |

### piano_preset (the shared sound library)

Since migration 0072 a preset carries a slot per instrument on the piano
engine: `slot` is the piano's button, `chord_slot` the chord player's, each
1 to 5 and at most one preset of an account per slot and instrument. The
site's defaults are an app setting per instrument (`pianoPresets`,
`chordPresets`), five named presets each.

### amp_preset (the Practice Amp's library)

A saved amp rig (docs/practice-amp.md, "Presets"), migration 0085: in an
account's library like a piano preset, with the `instrument` it is for
(guitar or bass) and an optional `slot`, 1 to 6, at most one of an
account's presets per instrument and slot. `data` is the rig as JSON
(`AmpPresetDataSchema`). The site's defaults are the app settings
`ampPresets:guitar` and `ampPresets:bass`, six named presets each.

| column                 | type                         | notes                               |
| ---------------------- | ---------------------------- | ----------------------------------- |
| id                     | text PK (nanoid)             |                                     |
| account_id             | text FK → account            | indexed                             |
| created_by             | text FK → user, nullable     | indexed; null once the user is gone |
| name                   | text                         |                                     |
| instrument             | text                         | guitar or bass                      |
| slot                   | integer, nullable            | 1–6                                 |
| data                   | text (JSON, `AmpPresetData`) | validated by AmpPresetDataSchema    |
| created_at, updated_at | timestamp_ms                 |                                     |

### progression

A saved chord progression from the chord player's pad (docs/chord-player.md,
"The progression pad"): the tempo and meter it was jotted at and its
entries (a chord's name, wedge, MIDI notes and beats, or a rest) as JSON,
and its note board, in an account's library like a beat; chords or notes
may be empty, not both. Migrations 0069, 0070.

| column                 | type                           | notes                              |
| ---------------------- | ------------------------------ | ---------------------------------- |
| id                     | text PK (nanoid)               |                                    |
| account_id             | text FK → account (cascade)    | scope                              |
| created_by             | text FK → user (set null)      |                                    |
| name                   | text                           |                                    |
| data                   | text (JSON, `ProgressionData`) | validated by ProgressionDataSchema |
| notes                  | text, default ''               | a markdown note board (0070)       |
| created_at, updated_at | timestamp_ms                   |                                    |

### chord_style

A custom chord style from the chord player (docs/chord-player.md,
"Styles"): per degree and ring, the chord recipe a wedge carries and what
the 7 pad raises it to, as JSON, in an account's library like a
progression. Migration 0071.

| column                 | type                          | notes                             |
| ---------------------- | ----------------------------- | --------------------------------- |
| id                     | text PK (nanoid)              |                                   |
| account_id             | text FK → account (cascade)   | scope                             |
| created_by             | text FK → user (set null)     |                                   |
| name                   | text                          |                                   |
| data                   | text (JSON, `ChordStyleData`) | validated by ChordStyleDataSchema |
| created_at, updated_at | timestamp_ms                  |                                   |

## How the existing Blob code changes

**Pathnames become ID-based.** Today: `stems/<song-slug>/<filename>`. With
the database: `accounts/<accountId>/songs/<songId>/<stemId>.<ext>`. Slugs and
labels can then change freely, and `list()` is only needed for
reconciliation, never to render a page. The four test stems in the store now
are throwaways; delete them rather than migrating.

**Upload flow with rows:**

1. Client creates the song (`POST /songs/new` form action) → `song` row.
2. For each file the client calls `upload()` with `clientPayload =
   { songId, filename, label }`. In `onBeforeGenerateToken` the server checks
   membership, inserts a `stem` row with `status: "uploading"`, and returns
   the pathname built from the new stem id (`tokenPayload = { stemId }`).
3. When `upload()` resolves, the client decodes the file (the engine already
   does this) and `POST`s duration, channels, sample rate and peaks to
   `/api/stems/[id]/ready`, which sets `status: "ready"` and refreshes
   `song.duration_seconds`.
4. `onUploadCompleted` (production only; Blob cannot reach localhost) is a
   backstop: it marks the stem `ready` if step 3 never arrived, and it is
   where an orphan sweep can reconcile `list()` against `stem.pathname`.

**Pages read from Turso.** `/songs/[slug]` becomes
`/a/[account]/[project]/[song]` and its `load` selects the song and its ready
stems ordered by `sort_order`; `peaks` from the row lets the waveform draw
before the audio finishes decoding.

**Until there is auth.** Seed one `account` ("Lightning Jar"), one `user`
(Kevin) and an `owner` membership. `hooks.server.ts` puts the user and their
memberships on `event.locals`; the URL's `[account]` segment picks the
account. Viewing is public by URL; editing requires membership, checked per
mutation against the entity's own account, so the switch to Better Auth is a
change to the hook, not to the queries.

## Wiring

- `bun add drizzle-orm @libsql/client nanoid`, `bun add -d drizzle-kit`.
- `.env.schema` gains `TURSO_DATABASE_URL` (`@type=url`) and
  `TURSO_AUTH_TOKEN` (sensitive); both come from 1Password like the Blob vars.
- `drizzle.config.ts` as in replicator (`dialect: "turso"`, schema barrel).
  drizzle-kit runs outside Vite, so it is invoked through `varlock run`:
  `"db:generate": "varlock run -- drizzle-kit generate"`,
  `"db:migrate": "varlock run -- drizzle-kit migrate"`,
  `"db:studio": "varlock run -- drizzle-kit studio"`.
- Migrations are generated files committed under `drizzle/`; they run from a
  developer machine, not during the Vercel build.
- `src/lib/server/db/index.ts` creates the client from `ENV` (as replicator).

## Decisions to confirm

1. **`account` vs `org`.** Replicator calls the tenant `org`. Using `account`
   here matches how you described it, but Better Auth's default table for
   provider credentials is also named `account`; when Better Auth is added,
   set `account: { modelName: "auth_account" }` in its config. Recommendation:
   keep `account` and rename Better Auth's table.
2. **Peaks in the row.** ~8 KB JSON per stem, read on every song page. Fine
   for tens of stems per song. If songs grow to hundreds of stems, move peaks
   to a sidecar blob (`…/<stemId>.peaks.json`) and store only its URL.
3. **No stem versioning yet.** Replicator keeps an `audio_version` table.
   Re-uploading a stem here overwrites it. Adding versions later is a new
   table plus a `current_version_id` on `stem`, no migration of existing rows.
