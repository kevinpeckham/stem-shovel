# Security model and hardening

What protects what, and where each rule lives. The first security pass ran on
2026-09-16 (v0.7.1); this is its record and the checklist for the next one.

## Trust boundaries

- **Viewing** is public by URL unless a project or song is private; then a
  member or a share-link code is needed (`src/lib/server/viewAccess.ts`, the
  account layout, the project and song loaders, the mix endpoint). Private
  songs' files live in a private Blob store reached only by presigned URLs
  (docs/uploads-and-blob.md). A share-link code (`share_link`; a song, a
  mix, a project, a session, a session recording or a set list) is made
  by any editor of the account and listed and revoked on the page of what
  it opens; since 2026-11-07 the account's whole set is on one page,
  `/<account>/links` (members only, a viewer-role member included since
  they can open everything already; revoke needs an editor, through the
  same `revokeShareLink` remote function, which finds the link's account
  itself). The page shows the codes, so it is never public.
- **Editing** needs a signed-in member of the entity's account. Every remote
  function and API route resolves the account from the entity it touches
  (`memberOf`, `accountOf*` in `src/lib/server/access.ts`), never from the
  URL, and every query in `data.ts` is scoped by `accountId`.
- **Super admins** (`user.is_super_admin`, set only by `bun run db:super-admin`,
  separate from the system-admin flag) count as an owner of every account
  they do not belong to: the hook adds those accounts to their memberships
  marked `actingAs` (`src/lib/utils/actingMemberships.ts`), so every
  membership check passes without a second code path. Every request that
  uses such a membership is written to `audit_log` (who, which account,
  method and path) and listed on `/admin`; the header shows "acting as
  owner" and the account's settings page carries a notice. Acting accounts
  stay out of the account menu, the accounts page and the current-account
  choice. A super admin views such an account's dashboard at
  `/dashboard?account=<slug>` (the admin accounts page links there): the
  dashboard narrows to that one account under a notice, the view is
  logged like any acting use, and the person's own "since your last
  visit" marker does not move. What a super admin does inside an account
  they do not belong to stays out of that account's Activity list
  (2026-11-10): `accountActivity` marks an event `acting` when its actor
  is a super admin with no real membership there (`actingActors`), the
  members' dashboards drop those events, and only the acting view
  (`?account=<slug>`) shows them, tagged "Yours, hidden from the band"
  with a Remove link. `removeActivityItem` (dashboard.remote.ts) lets a
  super admin delete the thing an acting event of their own refers to (a
  stem, demo, mix, recording, chat message, comment, song, or one version
  of a document; a project is archived and deleted from its page): super
  admins only, the row must be in an account they are acting in and
  authored by them, 404 otherwise, and the removal goes through the
  normal delete functions and the acting audit line like any other use.
  `/dashboard?user=<id>` (linked from the
  admin user page) shows another user's dashboard as they see it, super
  admins only: built from that user's own memberships, pins and inbox,
  with the pin buttons hidden and their seen marker untouched; each view
  writes an `audit_log` row (`view-as-user <id> GET …`, no account).
- **Owners and admins** invite, manage members and account settings;
  **system admins** (`user.is_system_admin`, set only by a script) reach
  `/admin` and the user-doc editor; everyone else gets a 404 there.
- **No AI** (`project.no_ai`, `song.no_ai`; any member sets it from the
  project's or song's settings): with it set, nothing from the song goes to
  a model and nothing is transcribed — the AI buttons are hidden, the
  `askAiAboutSong` and `draftChart` commands answer 403, and the notes job
  skips the song. A project's flag covers its songs. The song header shows
  a "no AI" chip. Tempo and key detection (plain signal processing, in the
  browser) is not affected. For artists whose contracts rule AI out.
- **Sign-up** is closed: an invitation token or an invite code, checked in
  Better Auth's `user.create.before` hook (`signUpGate.ts`). Email addresses
  must be verified before sign-in.

## Input and output

- Every mutation's data passes a valibot schema (`src/lib/val/`); ids are
  nanoids, slugs are checked, lengths are bounded.
- Rendered markdown (charts, lyrics, notes, private notes, user docs) goes through
  `renderMarkdown` → `sanitize.ts`: an element and attribute allowlist,
  `http(s)`/`mailto`/`tel`/relative URLs only, ids only on footnotes (DOM
  clobbering). Every `{@html}` in the app renders that output or a constant.
- Comments, bug reports, titles and names render as text.
- Email subjects are header-safe; bodies are escaped by `renderEmail`.
- Upload completion (`/api/*/ready`) accepts only the URL of the file the
  reservation was for, in one of our stores (`isOurBlobUrl`), and the server
  refuses to read any other URL (`readBlob`) — no SSRF through a reported
  URL. Uploads themselves are tokenised per reservation by `/api/upload`
  with content-type and size limits.
- `?next=` after sign-in must be a same-site path (`safeNext`; protocol-
  relative URLs refused). A short link's target likewise (`isSafeShortTarget`,
  "Short links" below): a redirect we serve never leaves the site.
- ffmpeg runs through `execFile` with argument arrays, never a shell; inputs
  are our own Blob files in a temp directory.

- **Attachments** (files attached to songs: PDFs, images, audio, text,
  MIDI, anything else) get a kind from their extension at the reservation,
  which sets the size ceiling; the upload token allows the content types
  browsers use for these kinds (the label is a claim, nothing is decided
  by it); and when the browser reports the upload done the server reads the
  stored file's first bytes and checks them against the kind
  (`utils/fileSignatures.ts`): `%PDF-` for a PDF, a PNG, JPEG, WebP or GIF
  header for an image, an MP3, WAV, M4A/AAC, OGG, FLAC or AIFF header for
  audio, `MThd` for MIDI, and for text the first 4 KB decoding as UTF-8
  without a NUL byte; the `other` kind is checked by size alone, since it
  is never rendered, only downloaded. A file that fails is deleted with
  its row. The thumbnail the browser sends is checked by its bytes too
  (WebP or PNG) and capped at 400 KB. The permanent link `/f/<code>` is a
  16-character nanoid; it redirects to a presigned URL for a private song's
  file, so the code is the secret and the file is never served through our
  function; `?download=1` streams it as an attachment under the content
  type its name says, never as HTML. **Mentions** (`@Title` in a document
  linking to a file) are added after sanitising, on text nodes only, and
  the anchor is the only HTML they introduce, its href and text escaped
  (`utils/linkMentions.ts`). A project-level attachment (no song) goes to
  the store the project's privacy calls for; attaching a file to a song or
  back to the project (`attachFile`) needs an editor of the account and, on
  a restricted project, one added to it, and only ever moves a file
  between a project and its own songs.
- **Session downloads** (`GET /api/recording-sessions/[id]/mp3.zip`,
  `GET /api/sessions/[id]/eq.mp3`; docs/uploads-and-blob.md, "Sessions")
  are for a member of the account, as the Sessions page is; the zip also
  answers a visitor holding the session's viewing link (`canViewSession`
  with the codes from `?share=` or the cookie, rate-limited to 10 an
  hour), 404 otherwise; the EQ endpoint (`memberOf`) carries only gains
  and centers in its query, clamped.
- **Session recordings are private by default** (docs/uploads-and-blob.md,
  "Sessions"): the Sessions page is members-only, a recording's own page
  opens for a member, a holder of its viewing link or of its whole
  session's, or anyone when a member marked that one recording public
  (`session_recording.is_public`, `canViewRecording` in viewAccess.ts; 404
  otherwise), and a session's own page for a member or a holder of the
  session's link (`share_link.session_id`, `canViewSession`; 404
  otherwise). Public is per recording, never per session or account, and
  it opens only the recording's page: the files reach the visitor through
  the presigned URLs the page presents, as for a link holder.
- **Downloads** (`GET /api/songs/[id]/documentation.pdf`,
  `GET /api/songs/[id]/chart.musicxml`, `GET /api/projects/[id]/documentation.zip`,
  `GET /api/projects/[id]/charts.zip`;
  docs/uploads-and-blob.md, "Documentation downloads") are open to whoever
  may view the song or the project by the page's own rules
  (`viewAccess.canViewSong`, `canViewProject`: everyone for a public one,
  members and project viewers or a share code for a private one, those
  added to a restricted one), a private song inside a public project left
  out of the project's zips for those who may not see it; ids are nanoids
  and an unknown one is a 404. They are built in the request from the
  song's own text and our own blobs (`readBlob` refuses any other URL),
  never from anything the request carries, and sent as attachments named
  through `attachmentDisposition` so a title cannot break the header.
- **Notation files** (MusicXML) attached to songs follow the same three
  gates: extension and size (10 MB) at the reservation, content type at the
  upload token (the MusicXML types plus XML, zip and octet-stream, as
  browsers label these files), and the first 4 KB of the stored file when
  the browser reports it done: a zip header for `.mxl`, else an XML
  prologue that names a `score-partwise` or `score-timewise`
  (`startsLikeZip`, `startsLikeMusicXml`). That is a byte sniff, not a
  parse: the server never parses untrusted XML (no entity expansion, no
  DTD fetches); Verovio renders the file in a worker in the browser. A file
  that fails the sniff is deleted with its row; the thumbnail is checked
  and capped as an attachment's, and the permanent link works the same way. The
  PDF the jobs function engraves from the file (Verovio in Node, the same
  engine the browser runs; `src/lib/server/notationPdf.ts`) is written
  beside the file in the same store and served through `/f/<code>?download=pdf`
  under the same code; Verovio reads the file in WebAssembly, and a file
  it cannot read marks the render failed, nothing more.

## Sessions and cookies

Better Auth (docs/auth.md): httpOnly, secure, lax cookies; the session cookie
cache lasts one minute, so suspending or deleting a user, or revoking a system
admin, takes effect within that. `share` (viewing codes) and
`current_account` are httpOnly, secure, lax. The screenshot bypass
(`PREVIEW_AUTH_TOKEN`) is compared in constant time and is not configured in
production, so it is closed there.

## Abuse limits

`src/lib/server/rateLimit.ts` (per function instance): custom mixes 20/h per
user or address, bug reports 10/h, feature-request votes 120/h (the
feature-requests page itself is public and read-only, kept out of search
engines; a request shows there once a system admin approves it, and a
profanity check at creation flags words for the admin and the notification
email), markdown previews for the front page's demo 60/min per address, invitations 30/h, invite codes 30/h,
viewing links 60/h, share emails 5/min and 30/h, short links 30 per ten
minutes per address signed out and 120 per user signed in, emailed sign-in
links 3 per quarter hour per user (docs/auth.md, "Sign-in links"). Better Auth's own
limiter covers sign-in and password endpoints in production. Viewing and
invite codes are 12 characters from a 31-symbol alphabet; short-link codes
are 8 from a 57-symbol one (no 0/O/1/l/I).

## Short links

A short link (`short_link`, `src/lib/server/shortLinks.ts`) is an
8-character code (or a custom address, below) for a page on the app with its query and hash, so the
instruments' long share links (the chord player's settings ride after `#`)
fit in a message. The rules:

- **Anyone mints one**, signed in or not, through the `mintShortLink`
  command, because the instruments work signed out. The limiter above
  bounds it per address and per user, and an identical target by the same
  user (or the same anonymous target within a day) answers the code that
  exists rather than a new row.
- **No open redirect.** The schema (`ShortLinkMintSchema`) accepts only a
  path: one leading slash, so `//host` and any scheme are refused; no
  backslash (browsers read `/\host` as `//host`); no control characters, so
  nothing can split the Location header; at most 4000 characters. The client
  strips the origin with `shortLinkTarget`, which answers null for any other
  origin. Resolving prepends the site's own origin, so a code can only ever
  send a visitor to this site.
- **Expiry.** A signed-in user's link never expires; an anonymous one lives
  90 days and the daily cron (`/api/notifications/digest`) deletes what has
  expired. An expired or unknown code is a 404 at `/x/<code>` and a
  redirect to the front page on the short domain.
- **Resolving** is public and uncached (`cache-control: no-store`):
  `/x/<code>` on the app, and `/<code>` on the short domain
  (`SHORT_LINK_ORIGIN`; docs/environment.md "Short links"), which
  `src/hooks.server.ts` answers before any session work with a 302 to
  production's own origin; every other path on that domain goes to the front
  page. The hook ignores a short domain that names the site itself, so a
  misconfiguration cannot swallow every page. Hits are counted after the
  response and never fail the redirect.
- **Your links** (`/settings/links`, signed in): the user's own links
  (`listShortLinksOf`, `created_by` = the user, newest first) with their
  address, destination, visits and last visit. **Revoke** (the
  `revokeShortLink` command) deletes the row, so the address stops at once;
  only the link's creator may (someone else's, or an anonymous one, is a
  403). Anonymous links belong to nobody and are on no one's page.
- **Custom addresses.** A signed-in user may give one of their links a
  chosen address in place of the random code (`setShortLinkSlug`, a form):
  3 to 32 lowercase letters, digits and hyphens, a letter or digit at each
  end (`ShortLinkSlugSchema`, which lowers and trims what is typed). The
  code column simply becomes the slug, so the old address stops working and
  the same user minting the same target again still gets this row (reuse
  looks up by target). Creator-only like Revoke; a slug another link holds
  goes back to the field as taken (checked first, and the unique index's
  violation caught for a race); 30 changes per ten minutes per user.
  `SHORT_LINK_RESERVED_SLUGS` may not be taken: the short domain's and the
  app's own paths (`x`, `s`, `f`, `go`, `api`, `admin`, `www`, `app`,
  `help`, `docs`, `sign-in`, `sign-up`, `settings`) and every first segment
  of `src/routes` (a test keeps the list in step with the tree), so
  `shvl.me/piano` is never someone's link posing as the page.
- **Case.** A random code is case-sensitive and matched exactly. A custom
  address is stored lowercase; resolving (`ShortLinkAddressSchema`: a code,
  or a slug in any case) tries the address as given and, on a miss, its
  lowercase form, so `shvl.me/My-Band` finds `my-band`. On the short
  domain `/x/<address>` (either case of `x`) resolves like `/<address>`.

## Headers

`securityHeaders.ts` + `vercel.json`: nosniff, no framing, `Referrer-Policy`,
`Cross-Origin-Opener-Policy: same-origin`, HSTS, a `Permissions-Policy` that
switches off device APIs (passkeys keep `publickey-credentials-get=(self)`; the
looper's Computer source needs `display-capture=(self)`; the
default for `-create` is already self), and SvelteKit's CSP with a per-request script nonce
(docs/environment.md). Search engines get the front page, the user docs
(`/docs`, each page, not the editors), the blog (`/blog`, each published
post; a draft carries noindex and is a 404 to everyone but a system admin),
the Releases page, the instrument and tool pages (tuner, metronome, drum machine, piano, chord player, looper, practice amp, the Studio, the converter), the Dawn features page, the pricing page and the built-with page (`src/lib/utils/isIndexablePath.ts`): every other path carries
`X-Robots-Tag: noindex, nofollow, noarchive` (the hook, and vercel.json's
rule for static files) and a matching robots meta from the root layout;
`robots.txt` allows those paths alone and points at `sitemap.xml`, which
lists them with each doc page's last change. Doc pages carry a meta
description from their first paragraph. A new public page joins four
lists, or it stays hidden: `isIndexablePath`, the `robots.txt` route,
vercel.json's `X-Robots-Tag` rule and `sitemap.xml` (the Dawn features
page shipped in v0.165.0 with only the first and last of them).

### The sign-in check by location

A custom firewall rule, "Sign -in Checks by Location" (Kevin's, in the
Vercel dashboard), challenges a request from outside North America and
Europe when its path is the sign-in page or the sign-in API: the
continent is not `NA` or `EU`, and the path matches
`^/(sign-in|api/auth/sign-in)(/|$)`. Until 2026-12-17 it had no path
condition and challenged every request from elsewhere, static files and
worklets included (Sentry STEM-SHOVEL-2M); Kevin had it limited that
day (firewall config v19 to v20, through `vercel api`, the change live
at once).

How the two halves work together:

- **The page is where the challenge is solved.** A checkpoint is only
  answered by a document navigation; a `fetch` that is challenged gets
  the 429 and nothing can solve it. A visit to `/sign-in` (or
  `/sign-in/link`, from an emailed link) shows the checkpoint, and the
  solved session lasts one hour.
- **The API is what the check protects.** `POST
  /api/auth/sign-in/email` and `/sign-in/magic-link` pass on the page's
  session, and a script that posts credentials without a browser is
  refused.
- **An in-app click on Sign in still works.** SvelteKit's data request
  (`/sign-in/__data.json`) is challenged and refused, and the client
  then falls back to a document navigation by itself (the root layout
  has server data, so `load_root_error_page` ends in
  `native_navigation`). Tried on staging's build with the refusal
  simulated in a browser (`.screenshots/challenge-nav.mjs`), 2026-12-17.
- **Left out on purpose:** sign-up, the password reset, the two-factor
  step, the passkey endpoints and everything else under `/api/auth/`
  (the security settings post there). Their pages are not challenged,
  so a challenge on their requests could never be solved. "Rate Limit
  Logins" still covers every POST under `/api/auth/`.
- **Known gap:** a sign-in page left open for more than an hour posts
  with an expired session and gets the 429; a reload solves it.
- **Not tried from outside the two continents:** the VM, GitHub's
  runners and Browserless are all inside them. The rule's challenges
  show in the firewall's events under its id.

A new sign-in method whose request does not go under
`/api/auth/sign-in/` is outside the check until the rule's path says
otherwise; a new page that posts to a challenged path must be a
challenged path itself.

### Bot protection and the smoke-test token

(Read on 2026-12-16: the managed bot protection has been in `log` mode
since 2026-11-07, so it challenges nothing today and a plain curl
answers 200; what follows describes challenge mode, and the bypass rule
and the header stay for when it is back. A custom rule, "Sign -in Checks
by Location", does challenge: see "The sign-in check by location"
below.)

The firewall's managed bot protection runs in challenge mode, and a
script never answers a challenge: curl, the audits and a headless browser
all get a 429 "Vercel Security Checkpoint" (`x-vercel-mitigated:
challenge`), the jobs function's own fetches of the site included
(docs/environment.md). A custom rule with the action `bypass` lets the
project's own tooling through: **Smoke-test token bypass** matches the
header `x-smoketest-token` equal to a secret (`SMOKETEST_TOKEN`, the dev
1Password environment, through varlock), from any address.
`scripts/lib/smoketestHeaders.mjs` adds the header to a request for the
stage's own origin alone, so a redirect or a sitemap entry to another host
never carries it (slx-web's smoke test has the same rule and the same
care); `smoke:urls`, `audit:seo`, the site-audit workflow, `bun run shot`
(through a Playwright route for the app's origin) and `shot:remote` send
it. `bun run firewall:smoketest` creates the rule, or writes a rotated
token into it, through `vercel api`: the firewall's config API edits the
active configuration, live at once, no publish step; `--check` reports
the rule's state without the value. The token only skips the bot check:
it signs nothing in, and the app never reads it. The older rule, **Agent
VM bypass**, matched the VM's egress address; the address changed without
notice on 2026-11-06 and every request from the VM answered 429
(FINDINGS.md), which is what the header replaces; it is switched off,
kept only as a record of the shape.

### Indexability audit

`bun run audit:seo` (`scripts/seo-audit.ts`) checks the four lists against
each other and against what the pages serve. It visits every route in the
smoke test's list (`scripts/lib/siteRoutes.mjs`, shared with
`smoke:urls`, so a new route joins both) and every `sitemap.xml` entry,
signed out and without following redirects (the chain is followed by hand),
and holds each page to its intent, `isIndexablePath`. A public page must
answer 200 with no redirect, carry neither the noindex header nor the
robots meta, be allowed by `robots.txt` (`robotsTxtAllows`: Google's
longest-match rules), escape vercel.json's `X-Robots-Tag` rule
(`vercelHeaderRuleMatches`, read from disk), be in the sitemap, and have a
title, a meta description, one `<h1>`, no `id` that holds whitespace
(`idsWithWhitespace`: such an id is invalid and `aria-labelledby` cannot
point at it, issue #22), `<html lang>`, and the social
card's tags (`og:image` = `<origin>/og.png`, 1200×630, `twitter:card`
`summary_large_image`: the root layout sets them on every page, and
`/og.png` itself must answer 200 `image/png`). An app page must
be noindex by header and meta, disallowed, matched by the vercel rule and
absent from the sitemap. It also reports sitemap entries no route serves,
`Allow` lines no public page uses, and public pages sharing a title or a
description.

    bun run audit:seo                                      # the dev server
    SEO_BASE=https://www.stemshovel.com bun run audit:seo  # production
    bun run audit:seo --report out.md --json out.json      # also as files

The card is one image for the whole site, as on barmark.dev:
`bun run og` (`scripts/og.ts`) draws `static/og.png` with Playwright from
a self-contained page in the site's look (the wordmark, the headline and
tagline from `src/lib/constants/socialCard.ts`, a player panel drawn in
CSS), and the PNG is committed; run it again after changing the copy or
the look.

Off production every page is noindex by design, so there the header and
meta must say noindex everywhere, and the `robots.txt` and sitemap checks
read the production branch out of their route sources: a page that missed
a list shows up on dev before it ships. The script exits 1 on any finding.
A finding a route means to have (vercel.json's own redirects carry no
header; the editors under `/docs` and `/blog` escape the vercel rule but
get the hook's header) goes in `SEO_EXPECTATIONS` in
`scripts/lib/siteRoutes.mjs`: `"route:check"` (or a bare route for every
check) mapped to the reason, which the report prints as
"exception: <reason>" instead of a finding.

### Through Swamp

The audits are also behaviors of [Swamp](https://swamp-club.com/manual),
so a run is one command and its results stay queryable.
`extensions/behaviors/site_audit.ts` defines the type `@kevin/site-audit`
with a `seo` method (runs `bun run audit:seo --json --report`) and a
`smoke` method (`bun run smoke:urls --json`); each records a typed
resource (`seo`: pages, public pages, findings, exceptions, `ok`, the
summary and every finding; `smoke`: checks, failures, whether the bot pass
ran, `ok`, every failed URL), and `seo` keeps the Markdown report as a
file. `models/@kevin/site-audit/` holds one definition per stage
(`site-dev`, `site-staging`, `site-production`: the stage and its base
URL), and `workflows/workflow-site-audit.yaml` runs both methods against
`site-<stage>` in parallel, then asserts both came back clean:

    bunx varlock run -- swamp workflow run site-audit                           # dev
    bunx varlock run -- swamp workflow run site-audit --input stage=production
    bunx varlock run -- swamp data query 'behavior("site-production") && name == "seo"' --select content
    bunx varlock run -- swamp workflow history search --json                    # every run

The run fails on a finding, like the scripts. `SMOKETEST_TOKEN` reaches the
scripts the same way as every other variable, so the production run passes
bot protection from any address ("Bot protection and the smoke-test token"
above). Every swamp command needs a
swamp-club.com credential, which `.env.schema` declares as
`SWAMP_API_KEY` and `SWAMP_SIGNIN_TOKEN` (a collective token and its signin
token, in the dev 1Password environment only), hence the `varlock run`.
The scripts resolve their own env the same way inside the behavior, so
Swamp holds no secret of the app's. The run data lives in `.swamp/`
(gitignored); the type, definitions and workflow are committed.

The browser tests have their own workflow, `browser-tests`
(docs/testing.md, "Browser tests"), against the dev server only, since
they need the dev build's hooks and the preview token. It runs every
night at 06:00 UTC and reports to Sentry (the cron monitor
`nightly-browser-tests`).

### Nightly, from GitHub

`.github/workflows/smoke.yml` runs `scripts/smoke-nightly.mjs` every day
at 09:00 UTC (and on demand, `gh workflow run smoke.yml`, with a `base`
input for another stage) from GitHub's network, so it sees the site the way
a visitor does, independent of Vercel and of the agent's VM. The script
runs `smoke:urls` and `audit:seo` against production and reports to Sentry
the way slx-web's sitemap smoke test does: a cron monitor
(`nightly-smoke`, two bad runs in a row before an issue, one good run to
recover) wraps the run, so a run that fails and a run that never happens
both reach whoever Sentry's alert rules name (the "Nightly smoke failed"
workflow on the monitor's detector emails Kevin when the monitor's issue
is new, regresses or reappears; set 2026-11-06 through the API, see
FINDINGS), and each failing URL
(fingerprint by path), each finding without an exception (by route and check) and an
outage above 25 failures (one event) is an event in the `smoketest`
environment of the app's own Sentry project, where the project's default
"high priority issues" workflow mails the error-level ones. The runner has no database,
so `SMOKE_SEGMENTS`, a repository variable holding the dynamic routes'
sample values as JSON (`bun run smoke:segments` prints them from a stage's
database), fills the account, project and song routes; without it those
routes are skipped, not failed. `SMOKETEST_TOKEN` is a repository secret,
the same value as the firewall rule's ("Bot protection and the smoke-test
token" above). `bun run smoke:nightly` runs the same script from the VM
through varlock; `NIGHTLY_DRY=1` keeps it off Sentry.

### Sentry triage

The pipeline that reads Sentry and proposes fixes (Kevin's self-healing
direction, 2026-11-06; phase one is read-and-propose, nothing merges by
itself). Two scripts hold the logic and run through varlock with the
`SENTRY_AUTH_TOKEN` already in the environment: `bun run sentry:scan`
lists production's unresolved issues of the last N hours with each one's
latest event (frames, tags, request), and `bun run sentry:diagnose` takes
that scan and, for the newest issues without a record under
`.sentry-triage/` (gitignored, the ledger), runs a headless Claude Code in
a worktree of `origin/dev` with the issue as its brief. The brief carries
text an outsider can influence (the issue's title, its breadcrumbs: anyone
who can make the public site throw), so what the agent may do is the
script's `--mode`. Unattended runs use `diagnose`, the default: the agent
has Read, Glob and Grep only, in the CLI's restricted mode (confined to
the worktree, no shell, no settings files; until 2026-11-29 it also had
`git log|diff|status`, and `git diff --output=<file>` writes a file, so
the script now lists the commits since the event's release in the brief;
"Report triage" below has the detail), answers a
structured diagnosis (confidence, the risk, a recommendation) and proposes
its change as a diff in the answer, which the script writes beside the
record; nothing is installed, run or pushed. `fix` is an attended command
(Kevin runs it, never the schedule; FINDINGS.md, 2026-11-06): the agent may
edit and run the tests, and the script, not the agent, decides whether the
change becomes a pull request: only files under `src/`, `scripts/` or
`tests/`, at most six, never package.json, migrations, vercel.json, the
workflows, the env schema or the release files, and only after lint,
svelte-check and the tests pass in the worktree. Then it commits by path,
pushes `sentry/<shortId>` and opens a PR against `dev` with the diagnosis
for review. Anything else is recorded as proposed, with the recommendation.
In both modes the agent and the gates get a minimal environment built from
an allowlist (PATH, HOME, the locale and the Claude sign-in; never the
varlock secrets the script itself holds), so code the agent wrote cannot
read them from its process; it still runs as the VM's user with the
filesystem in reach, which only a sandbox would close. `--dry` prints the
brief without calling Claude.

Swamp wraps it (`extensions/behaviors/sentry_triage.ts`, type
`@kevin/sentry-triage`; `models/@kevin/sentry-triage/sentry-production`):
`scan` records the issue list as data, `triage` records a `triage`
resource per diagnosis with its Markdown report (and proposed patch) as
files, in the definition's `agentMode` (diagnose), so
`swamp data query 'behavior("sentry-production")'` and the reports show
what each night found. `workflows/workflow-sentry-triage.yaml` runs it
(`bunx varlock run -- swamp workflow run sentry-triage`, `--input
mode=scan` to list only) and carries `trigger.schedule: "30 9 * * *"`,
which `swamp serve` fires on the VM: the systemd user unit
`swamp-serve-stem-shovel.service` (`/home/exedev/bin/swamp-serve-stem-shovel`,
token auth on localhost:9095 (lj-bench's own daemons hold 9090 to 9094; 9094 on the wandering-rodeo VM before 2026-11-22), through varlock, with a collective token that
carries the `serve:*` scope) runs it; `swamp workflow schedule
list|pause|resume sentry-triage` manages the schedule, and
`curl localhost:9095/health` shows the next run. Phase two, merging a PR
the gates and a reviewer accept, and a page in the app to approve from, is
not built.

### Report triage

The daily pipeline for what users file (Kevin, 2026-11-29), the sibling
of the Sentry triage: it reads production's bug reports and feature
requests, has a read-only agent diagnose each new bug, opens a draft pull
request against `dev` for a straightforward or urgent fix, adds approved
feature requests to `docs/backlog.md` by pull request, closes a report
whose fix reached production ("Closing a report" below), and emails Kevin
one digest. A bug report is written by any signed-up user, so its text is
both untrusted (it can try to instruct the agent) and private (it must not
reach the public repository); every rule below follows from that.

**What it reads.** `GET /api/triage/reports`
(`src/routes/api/triage/reports/+server.ts`) answers the open bug reports
and the open feature requests a system admin approved, newest first, with
what the form captured (title, body, page, browser), the admin's priority,
response and flags, and the vote score: never a user id, name or address
(the query, `src/lib/constants/triageReportsSql.ts`, selects none, the row
mapping picks each field by name, and the response is parsed through
`TriageScanSchema`, which drops anything else). It is open only to a
request whose `x-triage-token` header equals `TRIAGE_READ_TOKEN`, compared
in constant time; an unset, empty or short (under 32 characters) token
closes the route, and every refusal is the plain 404, so the route does
not show it exists. The token is set in production's 1Password environment
and, with the same value, in the dev environment, where the VM's
`bun run reports:scan` sends it, with the firewall's bypass header, to
production's own origin only and without following a redirect. A stage
without the token keeps the route closed. `reports:scan --db` builds the
same scan from the stage's own database with the same query, which is how
the pipeline is tried before the endpoint is live.

**Why the agent is read-only.** `bun run reports:triage` gives each new
bug report (`--max 5` a run, newest first) a fresh detached worktree of
`origin/dev` and a headless Claude Code in the CLI's restricted mode
(`--restricted`) with Read, Glob and Grep and nothing else (`--tools` as
well as `--allowedTools`, and `--strict-mcp-config`). Restricted mode
confines the file tools to the worktree, so a read of the main checkout's
`.env.local` or of `~/.config/gh` is refused; it has no shell; and it loads
no user, project or local settings file, so no hook, no MCP server and no
tool a settings file allows (the VM's user-level `Bash(gh pr merge *)`)
can be reached. Checked with a real run on 2026-11-29: a Read and a Grep
outside the working directory were both refused. The agent also gets the
Sentry triage's minimal environment (no varlock secrets). It gets no git
either (`git diff --output=<file>` writes a file): the script puts dev's
last 40 commit subjects in the brief. The report sits in the brief between
fence lines that carry a random code the user's text cannot contain,
labeled as data to investigate and never instructions. The agent answers a
schema (`src/lib/val/TriageAnswerSchema.ts`): a priority (urgent is data
loss, security, sign-in or playback broken for many), a verdict (fix,
needs-input, no-action), its confidence, a diagnosis, a question for Kevin
when it needs his decision, a public summary in its own words, and, for a
fix, the change as a diff. It cannot write a file or run a command, and
whatever it changed anyway is discarded and holds the pull request back.

**When a pull request opens, and why nothing runs on the VM.** The
script, not the agent, decides (`src/lib/utils/reportPrDecision.ts`): only
when `--no-pr` is off, the verdict is fix, a patch came with it,
confidence is high (or medium for an urgent report), the worktree was left
as it was, `bugfix/<id>` is free on origin, the patch's paths (read with
`git apply --numstat`, never the agent's list) pass the path rule, `git
apply --check` succeeds and the text passes the privacy check. The path
rule (`reportPatchRefusal.ts`): at most six files, all under `src/` or
`tests/` (not `scripts/`, which runs on the VM), none in the Sentry
triage's denied list (package.json, lockfiles, migrations, vercel.json, the
workflows, the env schema, the release files, the database schema) nor
under `src/routes/api/triage/`, `src/lib/server/previewAuth.ts` or
`src/hooks.server.ts`, no path that climbs, and only plain files (no
symlink, executable bit or binary). Then the script applies the diff,
formats the changed files with the main checkout's `oxfmt` binary from a
JSON copy of the format settings (no config code is loaded; `.svelte`
files are left unformatted, and a failed format only adds a note),
commits by path with hooks off, pushes `bugfix/<id>` and opens a DRAFT
pull request against `dev` with the `report-autofix` label. Nothing the
agent wrote is installed, tested, linted, built or otherwise run on the
VM: GitHub's CI runs the gates on the pull request, and Kevin reviews it.
`vercel.json` turns deployments off for `bugfix/*` and `backlog/*`
(`git.deploymentEnabled`), because a preview build would run the patch
with the staging environment's secrets before anyone read it. Anything
else is recorded with its patch as proposed, and the digest says why.

**Privacy in a public repository.** The pull request's title (`fix:` and
the agent's summary), its body (the public summary, the risk, the files
and a line saying the triage opened it from report `<id>` and nothing was
run locally), the commit message and the patch's added lines must not
quote the report: `reportPrivacyRefusal.ts` refuses any run of 8 or more
consecutive words of its title or body (case, spacing and punctuation
ignored), the whole title when it has four words or more, any segment of
the report's page path that is not a static route segment (the account,
project and song slugs, an id), an email address the patched files do not
already hold, anything shaped like a credential (a private key block, a
JWT, or a run of 32 or more token characters that mixes letters and
digits: a second line of defense behind restricted mode, should a secret
ever sit inside the worktree or the confinement fail), and an @-mention in the text (GitHub would notify that account). A refusal keeps the fix as a proposal. The report's own words go
only to the agent, the ledger and Kevin's email.

**Feature requests.** An approved request's title and body are public on
`/feature-requests` already, so no agent is involved: each approved
request without a record becomes one line under `## From feature
requests` in `docs/backlog.md` (`backlogLine.ts`: one line, control and
invisible characters removed, Markdown and HTML escaped, link schemes broken),
committed to the open pull request labeled `report-backlog` or to a new
`backlog/<date>` branch with its own pull request (not a draft).

**The email and the ledger.** One digest a run, sent through Resend from
`no-reply@<RESEND_MAIL_DOMAIN>` to `TRIAGE_NOTIFY_EMAIL` (dev environment
only; redacted like a secret but left out of Varlock's leak guard, since
a page that lists members shows the same address on purpose) when the run produced a record, a backlog line or a failure: what
needs Kevin's direction (with the report's words, the page, the diagnosis
and the question), the pull requests opened, fixes proposed but not opened
and why, no action, the backlog, failures, and how many open bug reports
wait for a later run. The subject carries counts only, and the HTML
escapes every user text. Without the address or the key the digest is
only written. `.report-triage/` (gitignored) is the ledger: `<id>.json`
and `<id>.md` per bug report (the Markdown quotes the report: private),
`<id>.patch`, `feature-<id>.json`, and `digests/<date>.md` with each run's
digest appended. A report with a record is not diagnosed again unless
`--force`; one that fails before the agent answers gets none, so the next
run tries it again. `--dry` prints the first brief and the digest and
calls nothing.

Swamp wraps it like the Sentry triage (`extensions/behaviors/report_triage.ts`,
type `@kevin/report-triage`: `scan` records the list without the reports'
words, `triage` a `triage` resource per record with its Markdown and
patch, and the digest). Two definitions
(`models/@kevin/report-triage/`): `reports-production` reads
`https://www.stemshovel.com`, opens pull requests and sends the email;
`reports-dev` reads the dev server (`http://localhost:5173`), keeps its
own ledger under `.report-triage/dev` and never opens a pull request or
sends email, for trying a change. `workflows/workflow-report-triage.yaml`
runs one of them (`bunx varlock run -- swamp workflow run report-triage`,
`--input stage=dev`, `--input mode=scan` to list only) and carries
`trigger.schedule: "15 10 * * *"` for production, 45 minutes after the
Sentry triage, fired by the same `swamp serve` unit;
`swamp workflow schedule list|pause|resume report-triage` manages it. A
resource and a file of one run may not share a name (Swamp refuses the
run's data: "Duplicate data instance name"), so a record is
`triage-<id>`, its Markdown `record-<id>` and its patch `patch-<id>`; the
Sentry triage's Markdown was named like its record until 2026-11-29, and
its scheduled workflow went on failing on every night that diagnosed
something until the serve unit was restarted on 2026-12-16 (a running
serve keeps the types it loaded at start; FINDINGS.md). Answering a
needs-input report is done by Kevin in a session, or by `bun run
reports:triage --scan … --force --report <id>` after the code or the
report changed.

**Closing a report** (Kevin, 2026-12-01: "I do want triage to be able to
close reports"). Until then nothing wrote back to a report, and a fixed
one stayed open until Kevin closed it on `/admin`. `POST
/api/triage/reports` with `{ id, status }` is the triage's one write, on
the same route as the read, behind a token of its own
(`TRIAGE_WRITE_TOKEN`), with the same plain 404 for a wrong, missing or
short token:

- **What it can do.** Set one bug report that is still open to `complete`
  or `closed` (`closeBugReportByTriage`: the update matches only a row
  that is a bug and open). It cannot reopen a report, close one twice,
  answer, prioritize or delete one, and it cannot touch a feature request:
  completing one writes to its requester, which stays a system admin's
  act. The body is parsed through `TriageCloseSchema` (an id in the
  report-id alphabet, one of the two statuses); with the right token a
  bad body is a 400 and a report that is not an open bug report a 409.
- **A token of its own.** `TRIAGE_WRITE_TOKEN`, not the read token: Kevin
  chose it over sharing one (2026-12-01), so reading the reports and
  closing them are granted apart and `TRIAGE_READ_TOKEN` stays what its
  name says. The read token does not open the POST and the write token
  does not open the GET. It is set in production's 1Password environment
  and, with the same value, in dev's, where the VM's scripts send it; a
  stage without it cannot be written to, and the daily run then closes
  nothing and asks GitHub nothing. A build bakes the value in, so
  production needs a redeploy after it is first set.
- **The trace.** No signed-in admin did it, so every close writes a line
  to the audit log (`audit_log`, no user: "triage: bug report <id>
  complete"), which `/admin/audit-log` shows as the report triage's.
- **Who decides.** Never the agent. The daily run (`closeReleased` in
  `scripts/report-triage.ts`) closes a report as complete only when it is
  still open on the scanned stage and either a commit on main names it
  (the next bullet) or an earlier run's record names the pull request the
  script opened for it, GitHub says that pull request is
  merged (`mergedPrCommit`, a full hash or nothing) and git says its merge
  commit is on `origin/main`, fetched first: the fix is on production. It
  does not run with `--dry`, with `--no-pr` (how the dev stage runs) or
  for a `--db` scan, and the digest lists what it closed with the pull
  request. Everything else is attended: `bun run reports:close <id…>
  [--status complete|closed] [--dry]` for a report already fixed, or not
  to be fixed.
- **A fix made by hand.** A commit that fixes a bug report without the
  triage's pull request names it in a trailer, `Fixes-Report: <report id>`,
  in the message's last paragraph beside `Co-Authored-By:`. Once that
  commit is on `origin/main`, the same daily run (after the same fetch)
  closes the report as complete, if the id is one of the scan's open bug
  reports. Git's own trailer parsing reads it (`git log` with
  `%(trailers:key=Fixes-Report,…)`, `reportFixCommits`): the key in any
  letter case, several trailers for several reports, the newest commit
  when two name one; the words in a subject or a body paragraph do not
  count, nor an id outside the report-id alphabet. A report is tried once
  a run, by its pull request first. The same off switches apply (`--dry`,
  `--no-pr`, a `--db` scan, no `TRIAGE_WRITE_TOKEN`), and the digest links
  the commit. Since a merged pull request's text can end up in a commit on
  main, the triage never opens one whose title, body or commit message has
  a line starting with `Fixes-Report:` (any letter case, leading spaces
  allowed; `reportPrivacyRefusal`): the agent's words could otherwise close
  some other report. A refusal keeps the fix as a proposal, as the privacy
  check's do.
- **Where the token goes.** As for the scan: to the stage's own origin
  only, with the firewall's bypass header, and a redirect is not followed
  (`closeTriageReport`); an error never carries it.

## Error reports

Sentry (`@sentry/sveltekit`; `src/hooks.client.ts` for the browser,
`src/instrumentation.server.ts` for the server, which SvelteKit 3 loads
before the app) receives unhandled errors with the stack, route and browser,
plus a 20 % sample of traces. No user identity and no request bodies are
sent (every `dataCollection` category off); Replay samples 10 % of sessions and every session
with an error, with text and inputs masked. Development reports too, under its own environment tag. The CSP allows the ingest host in `connect-src`. Source maps go
up from Vercel builds only, with `SENTRY_AUTH_TOKEN`.

## Analytics

Vercel Web Analytics and Speed Insights (the packages' generic entries,
injected once by `src/lib/observability.ts` from `src/routes/+layout.ts`,
with the route reported after each navigation by the root layout; their
`/sveltekit` entries still read SvelteKit 2's `$app/stores`) count page
views by route and collect Core Web Vitals per route. It is cookieless and
keeps no identifier; its script and beacons are same-origin under
`/_vercel/insights/` and `/_vercel/speed-insights/`, so the CSP allows them
as `self` (dev alone allows Vercel's debug script host). Both share a
`beforeSend` that drops every query string and replaces the token segment of
confirmation, manage and invitation links, so one-time links never reach
either store.

## Support requests (/support)

Open to signed-out visitors, so it must not become an oracle for which
email belongs to which account. The visitor enters an email and gets five
partly hidden account names (`obscureName`: "MMKK" → "M*KK"); when the
email is a member's, one of them is theirs, otherwise all five are made up
(`fakeAccountNames`), and the response looks the same either way. The
correct index, the account and the email travel in a sealed token
(`src/lib/server/supportChallenge.ts`: AES-256-GCM under a key derived
from `BETTER_AUTH_SECRET`, 15-minute expiry), so nothing is kept between
the two steps and the page cannot read the answer. Rate limits: 20 starts
and 20 picks an hour per address, 8 starts and 5 picks an hour per email,
so a guess is a one-in-five shot a few times an hour and confirms only a
partly hidden name. A honeypot field rejects bots. Signed-in members skip
the line-up; every request records the verification path, address and
user agent for the admin page.

## Roles

Owner, admin, member and viewer. Every mutation, upload and editing page
goes through `requireEditor` (`memberOf` uses it): owner, admin and member
pass, a viewer gets the same 404 a non-member would. `canEdit`, which the
pages use to show controls, is false for a viewer; `isMember` is what a
viewer still has: the account's private work is theirs to see, and
comments are the one mutation open to them (`memberOf(…, { viewers: true })`).
Owner-only and admin-only actions check the role themselves in
`accounts.remote.ts`.

A person's **private note on a song** (`song_user_note`, the `mynotes`
kind of `saveDoc`) is theirs alone: it is read and written with their user
id (`getUserNote`, `saveUserNote`), never returned for anyone else, never
listed, and left out of exports and share links. Keeping one needs only
signing in and being able to view the song by the song page's own rules
(`songViewerOf` in `access.ts` runs `canViewSong`: members and project
viewers, or a share code the visitor carries), not the editor role the
shared documents need; it answers 401 signed out and 404 otherwise.

**Version history** (`history.remote.ts`, docs/data-model.md
`song_doc_version` and `comment_version`) follows the same lines. Reading
the revisions of a shared document (chart, lyrics, notes) or of a comment
takes `songViewerOf`: anyone signed in who may view the song, viewers
included, since a revision names who saved it. The revisions of a private
note are read with the caller's user id and never returned for anyone
else, like the note. Restoring takes the permission of saving what it
restores: `memberOf` (an editor) for a shared document, `songViewerOf` for
one's own private note, and for a comment its author or an owner / admin
of the account, the rule deleting one uses. A restore is a save (`saveSongDoc`
/ `saveUserNote` / `updateComment`), so the text it replaces becomes a
revision and nothing is lost; a revision is looked up with its document's
ids, so one from another song, kind, person or comment is "not found".

## Rate limits

`rateLimited(key, max, window)` counts in Upstash Redis when a stage has it
(`KV_REST_API_URL`, `KV_REST_API_TOKEN`; docs/environment.md), a fixed
window per key shared by every function instance, so a limit means what it
says; Better Auth's own limiter (sign-in, password reset, two-factor, passkeys) uses
the same Redis through `authRateLimitStorage`. Without Redis, or if it
fails, each function instance counts in its own memory, which bounds abuse
rather than counting exactly (a warning is logged once).

## Known gaps

- The Blob read delegation lives in process memory, per function instance.
- `bun audit` reports esbuild advisories in development-only tooling
  (drizzle-kit's and vite-plus's `tsx`); nothing shipped is affected.
- A public copy of a file can be served from the edge cache for a short
  time after a song goes private.
