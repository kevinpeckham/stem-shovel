<!-- BEGIN swamp managed section - DO NOT EDIT -->

# Project

This repository is managed with [swamp](https://github.com/swamp-club/swamp).

## Rules

1. **Search before you build.** When automating AWS, APIs, or any external service: (a) search community extensions with `swamp extension search <query>` — prefer `@swamp/*` official extensions first, (b) search local/installed types with `swamp behavior type search <query>`, (c) if a community extension exists, install it with `swamp extension pull <package>` instead of building from scratch, (d) extend an existing type if it covers the domain but lacks the method you need, (e) only create a custom extension behavior in `extensions/models/` as a last resort. Use the `swamp` skill for guidance. The `command/shell` behavior is ONLY for ad-hoc one-off shell commands, NEVER for wrapping CLI tools or building integrations.
2. **Extend, don't be clever.** When a behavior covers the domain but lacks the method you need, extend it with `export const extension` — don't bypass it with shell scripts, CLI tools, or multi-step hacks. One method, one purpose. Use `swamp behavior type describe <type> --json` to check available methods.
3. **Use the data model.** Once data exists in a behavior (via `lookup`, `start`, `sync`, etc.), reference it with CEL expressions. Don't re-fetch data that's already available.
4. **CEL expressions everywhere.** Wire behaviors together with CEL expressions. Always prefer `data.latest("<name>", "<dataName>").attributes.<field>` over the deprecated `model.<name>.resource.<spec>.<instance>.attributes.<field>` pattern.
5. **Verify before destructive operations.** Always `swamp behavior get <name> --json` and verify resource IDs before running delete/stop/destroy methods.
6. **Prefer fan-out methods over loops.** When operating on multiple targets, use a single method that handles all targets internally (factory pattern) rather than looping N separate `swamp behavior run` calls against the same behavior. Multiple parallel calls against the same behavior contend on the per-behavior lock, causing timeouts. A single fan-out method acquires the lock once and produces all outputs in one execution. Check `swamp behavior type describe` for methods that accept filters or produce multiple outputs.
7. **Extension npm deps are bundled; pin them.** Swamp's bundler inlines all npm packages (except zod) into extension bundles at bundle time. When the extension has a `deno.json`, the `deno.lock` beside it decides which versions are bundled; otherwise the registry's current release does. Always pin explicit versions in `npm:` and `jsr:` import specifiers (e.g., `npm:lodash-es@4.17.21`) — `swamp extension push` warns on unpinned and range specifiers.
8. **Reports for reusable data pipelines.** When the task involves building a repeatable pipeline to transform, aggregate, or analyze behavior output (security reports, cost analysis, compliance checks, summaries), create a report extension. Use the `swamp` skill for guidance.
9. **"Workflow" means a swamp workflow.** In this repository the word "workflow" (and "create/run/execute/validate/debug workflow", "automate", "orchestrate", "automated/nightly job") refers to a swamp workflow — a declarative YAML DAG of behavior-method steps authored via `swamp workflow create`. Load and follow the `swamp` skill for these requests. Do NOT interpret these as a request to build an agent task list, spin up worktrees, or schedule a cron/remote agent. Only use those orchestration mechanisms when the user explicitly names one (e.g. "task list", "subagent", "worktree", "cron", "remote agent") or explicitly asks you to do the work yourself step by step rather than author a swamp workflow.
10. **Use swamp, don't bypass it.** Always work through swamp commands — don't go around them with raw shell tools. Use `swamp data query` to find data, not `grep`/`find` on `.swamp/` files. Use behavior methods to interact with resources, not `curl`/`aws`/`gcloud`/`kubectl` when a behavior type already wraps that API — check with `swamp behavior type search`. Use `swamp help` for CLI discovery, not guesswork. Composing with swamp output is fine (e.g. piping `--json` through `jq`) — the anti-pattern is bypassing swamp entirely.
11. **Inspect reports after failures.** When a behavior method or workflow run fails, inspect its generated reports before retrying or changing definitions. Reports run even on failure and capture structured diagnostics — error messages, execution status, arguments, and data output pointers. Use `swamp report get @swamp/method-summary --model <model> --json` for method failures or `swamp report get @swamp/workflow-summary --workflow <workflow> --json` for workflow failures. Run `swamp help report get` to confirm current retrieval syntax.

## Skills

**IMPORTANT:** Always load swamp skills, even when in plan mode. The skills provide
essential context for working with this repository.

- `swamp` - Swamp CLI — behaviors, workflows, data, vaults, extensions, publishing, repos, reports, issues, and troubleshooting
- `swamp-getting-started` - Interactive onboarding for new swamp users

## Getting Started

If you were asked to read a task brief under `tasks/` (a file whose first
line is `<!-- swamp start brief v1 -->`), read that brief, then invoke the
`swamp-getting-started` skill and follow it from its brief entry point.

If the user is new to swamp or asks to get started, or a swamp command you
run shows this repository has no behaviors yet, invoke the
`swamp-getting-started` skill. It checks for existing behaviors itself and walks
new users through an interactive onboarding tutorial.

Otherwise, use the `swamp` skill to work with swamp behaviors.

## Commands

Use `swamp --help` to see available commands. For a machine-readable JSON
schema of the CLI (commands, options, arguments) intended for agent
consumption, run `swamp help [<command>...]` — e.g. `swamp help` returns
the full tree, and `swamp help behavior run` scopes to a subtree.

Behaviors (formerly models) are managed with `swamp behavior` — e.g.
`swamp behavior run <name> <method>` (or
`swamp behavior run @<type> <method> <name>` to run against a type
directly). Every `swamp model …` spelling remains supported.
<!-- END swamp managed section -->

# CLAUDE.md

Guidance for Claude Code when working in this repository. The README is the
human-facing overview; `docs/` holds the topic documents; this file is the
working agreement.

## Commands

```bash
bun run dev          # the VM runs this as a systemd unit on :5173 — do not start a second one
bun run test         # Vitest: unit (Node) + component (jsdom) projects — docs/testing.md
bun run test:coverage # the same with V8 coverage (text summary; the HTML report in coverage/, gitignored)
bunx varlock run -- bun run test:e2e   # Playwright against the dev server as the bot, fake microphone (tests/e2e; docs/testing.md "Browser tests")
bunx varlock run -- swamp workflow run browser-tests [--input filter=<spec>] [--input mode=nightly]   # Swamp: the browser tests against the dev server, the result kept as data (docs/testing.md "Browser tests"); 11 to 19 minutes; every night at 06:00 UTC in nightly mode, which also clears the run's notifications on dev and reports to Sentry (cron monitor nightly-browser-tests)
bun run e2e:report --run <file>   # tell Sentry about a browser-tests run: the cron monitor's check-in and an event a failed test; NIGHTLY_DRY=1 sends nothing
bun run e2e:tidy --since <ms> [--apply]   # the notifications a browser-tests run left in the DEV database (refuses any other): count, or delete
bun run check        # svelte-check, on tsconfig.svelte.json (TypeScript 7 needs Svelte's content mapper, which Oxlint refuses: FINDINGS.md, 2027-01-02)
bun run lint         # vp check: format check + Oxlint + tsgolint
bun run format       # Oxfmt (formats .svelte templates too)
bun run build        # vp build; output in .vercel/output
bunx fallow          # dead code, duplication, health
bunx fallow audit    # what CI gates on changed files, incl. the house rules (fallow-rules.json)
bunx fallow guard <file>   # which rules and import boundaries apply to a file, before editing it
bun run spell        # cspell over the prose (docs, user docs, README, changelog)
bun run stems        # generate the static test WAVs (gitignored)
bun run engraver     # copy @barmark/engraver (the Score view's Verovio) into static/engraver/<version>/, committed; rerun after an engraver bump (chartHtml.test.ts checks the digests)
bun run smoke:blob   # create a smoke project + song and upload through the real flow
bun run smoke:urls   # every route answers as expected, signed out and as the bot; SMOKE_BASE=https://www.stemshovel.com for production
bun run perf:routes <label>   # lab load timings of the tuner's pages on production (PERF_BASE for another stage): a cold visit, a press of On, five seconds listening, desktop and throttled; writes .screenshots/perf/<label>.json; --compare <before> <after> prints two runs side by side (docs/machines.md "On production, before and after")
bun run og           # draw static/og.png, the social card every page shares (docs/security.md "Indexability audit"); committed, rerun after a copy or look change
bun run audit:seo    # every route's indexability: sitemap, robots.txt, X-Robots-Tag (hook + vercel.json rule), robots meta, title/description/h1 against isIndexablePath; SEO_BASE=https://www.stemshovel.com for production; exits 1 on a finding (docs/security.md "Indexability audit")
bun run smoke:nightly   # smoke:urls + audit:seo against production, reported to Sentry (cron monitor + events); what .github/workflows/smoke.yml runs daily from GitHub; NIGHTLY_DRY=1 sends nothing (docs/security.md "Nightly, from GitHub")
bun run smoke:segments  # the dynamic routes' sample values as the JSON SMOKE_SEGMENTS takes (the GitHub repository variable), from the stage's database
bun run sentry:scan [--hours 24] [--json out]    # production's unresolved Sentry issues with their latest event (docs/security.md "Sentry triage")
bun run sentry:diagnose --scan out [--max 3] [--mode diagnose|fix] [--dry]   # headless Claude Code diagnoses the newest issues in a worktree with read-only tools and proposes a patch (diagnose, the default and the schedule); fix mode edits, gates and opens a PR against dev, attended only; records under .sentry-triage/
bunx varlock run -- swamp workflow run sentry-triage [--input mode=scan]   # Swamp: scan + diagnose as data; scheduled once swamp serve runs (the swamp-serve-stem-shovel user unit)
bun run reports:scan [--db] [--json out]    # production's open bug reports and approved feature requests through the token-gated /api/triage/reports (TRIAGE_READ_TOKEN); --db from the stage's own database (docs/security.md "Report triage")
bun run reports:triage --scan out [--max 5] [--report <id>] [--no-pr] [--no-email] [--dry]   # a read-only headless Claude Code diagnoses each new bug report; the script alone opens a draft PR against dev for a confident, small, private-safe fix (nothing runs on the VM: CI is the gate), adds approved requests to docs/backlog.md by PR, closes a still-open report whose own PR is merged and on main or that a `Fixes-Report: <id>` trailer of a commit on main names, and emails one digest; records under .report-triage/
bun run reports:close <id...> [--status complete|closed] [--dry]   # set open bug reports on production to complete (the default) or closed through the token-gated POST (TRIAGE_WRITE_TOKEN, its own secret); the route changes only an open bug report and leaves an audit line; REPORTS_BASE for another stage (docs/security.md "Closing a report")
bunx varlock run -- swamp workflow run report-triage [--input stage=dev] [--input mode=scan]   # Swamp: the report triage as data; production by default and on the daily schedule (the swamp-serve-stem-shovel user unit); stage=dev reads the dev server and never opens a PR or sends email
bun run audit:effects # every $effect in the components with the rationale on the line before it; exits 1 on one without (docs/testing.md "The $effect audit")
bunx varlock run -- swamp workflow run code-audit   # Swamp: the repo-level audits (audit:effects), asserted and kept as data
bunx varlock run -- swamp workflow run site-audit --input stage=production   # Swamp: audit:seo and smoke:urls against one stage (dev|staging|production), asserted, the results kept as data (docs/security.md "Through Swamp"); every swamp command runs through varlock, which supplies its swamp-club.com credential
bun run check:swing  # renders drum patterns through the machine's own code and measures the onsets: swing must move the odd sixteenths (dev server only)
bun run shot <path>  # full-page PNG of a dev-server page into .screenshots/ — then Read it
                     # signed in as the Screenshot Bot when PREVIEW_AUTH_TOKEN is set (docs/agent-screenshots.md)
                     # SHOT_BASE=https://www.stemshovel.com for a live stage: SMOKETEST_TOKEN rides along as the firewall's bypass header (docs/security.md "Bot protection and the smoke-test token")
bun run shot:remote <path>   # the same page rendered by Browserless (BROWSERLESS_TOKEN), the view from outside the VM; SHOT_BASE defaults to production (docs/agent-screenshots.md "Remote captures")
bun run firewall:smoketest   # create the firewall rule that matches x-smoketest-token = SMOKETEST_TOKEN with bypass, or write a rotated token into it; --check reports the rule's state
bun run db:generate / db:migrate / db:seed / db:studio   # drizzle-kit via varlock
bun run db:migrate:steps                # db:migrate one statement at a time, when Turso answers 502 to the batch (same journal)
bun run db:status                       # the last migration applied and any pending (APP_ENV=preview for staging); check production before a push to main
bun run db:chart-check                  # read-only: every chart on the stage read by the installed barmark; lists errors/warnings before a barmark bump (APP_ENV=preview for staging; production from Kevin's machine)
bun run db:bug-reports                  # read-only: the stage's open bug reports as text, for a terminal or to hand to an agent that cannot reach the stage (--all every status, --who adds reporters and addresses, --json <file>; APP_ENV=preview for staging; production from Kevin's machine)
bun run db:feature-requests             # the same for feature requests (--approved: only those approved for the public page)
bun run db:kind                         # read-only: the stage's Turso kind (engine or classic) and PRAGMA foreign_keys; engine = cascade.ts is load-bearing (FINDINGS "Study AW")
bun run db:fk-probe                     # the shared five-key foreign-key probe (docs/fk-coordinated-response-2026-11-03.md); writes and drops two scratch tables, so Kevin runs it on a stage
bun run db:preview-bot <account-slug>   # enrol the Screenshot Bot in an account
bun run db:system-admin <email>         # make a user the operator (/admin)
bun run db:super-admin <email>          # owner of every account, audited (docs/security.md)
bun run db:seed-docs                    # add the starting user docs (scripts/user-docs) where missing
bun run db:update-docs <slug...>        # refresh those pages from scripts/user-docs after the source changed; a page edited in the app is skipped (--force overwrites; --list / --restore <slug> <n> for its versions)
bun run db:update-docs --merge [--apply] # carry the seed files' changes onto pages edited in the app (a three-way merge; docs/user-docs.md); dry run without --apply
bun run db:delete-doc <slug...> [--apply]   # delete a page the app no longer reads, with its versions (dry run without --apply; the "releases" doc, 2026-11-05)
bun run db:left-only [-- --apply [--origin <url>]]   # MP3 renditions with sound on the left only (a phone's mono mic before the stereo fill): list, or clear and re-render folded to mono (docs/uploads-and-blob.md "The stereo fill")
bun run db:rerender-sessions [-- --apply <id…> | --apply --all]   # list a stage's session recordings (with sizes); clear their MP3s, failed ones too, to render again on the current code (opening the account's Sessions page starts them); prints the DB host first
bun run db:reset-stage [-- --wipe --admin <email>]   # rebuild dev or staging from the seed (never production); APP_ENV=preview for staging
```

Bun is the package manager (`packageManager` pin; `bun.lock` only). varlock
resolves env from `.env.schema` + `.env.local`; anything outside Vite runs
through `bunx varlock run -- <cmd>`.

## Stack

SvelteKit 3 + Svelte 5 runes (`experimental.async` on), Vite+ (`vp`, Vite 8),
UnoCSS (wind4, lj-website's config), Turso via Drizzle, Vercel Blob,
varlock + 1Password, adapter-vercel. Full picture: README.md and docs/.

## Conventions

- **Remote functions, not form actions.** Every mutation is a `form` or
  `command` in `src/lib/remote/*.remote.ts`, validated by a valibot schema
  from `src/lib/val/`. Domain errors go to fields with `invalid()`. Derive
  redirect targets from the database, never from the request URL (inside a
  remote function `url` is the calling page only when a browser supplies it).
- **Valibot schemas live in `src/lib/val/<Name>Schema.ts`**: the value array,
  the schema and the inferred type together (replicator's `$val` layout).
  Drizzle table files import only the types, with relative paths.
- **Drizzle**: one file per table under `src/lib/server/db/schema/`, all
  `relations()` in `relations.ts` (keeps table imports a DAG), text nanoid
  ids, `timestamps` from `columns.ts`, an index on every foreign key.
  **Turso does not enforce foreign keys** (`PRAGMA foreign_keys` is 0), so
  the schema's `onDelete` rules are documentation: a delete removes its
  children itself through `src/lib/server/cascade.ts`, and a new child
  table joins the right function there. `bun run db:sweep-orphans` reports
  what earlier deletes left; `--apply` removes it.
  Migrations are generated and committed; when a change would make
  drizzle-kit ask about a rename, split it into two generates.
- **Every query is scoped by `accountId` first** (`src/lib/server/data.ts`);
  a row from another tenant is "not found". The account comes from the URL
  (`/[account]/…`, resolved in `[account]/+layout.server.ts`) for pages, and
  from the entity itself (`src/lib/server/access.ts`: `memberOf`,
  `accountOf*`) for mutations. **Viewing is public by URL; editing needs a
  signed-in member** — gate controls on `data.canEdit`, never rely on it for
  security; `locals.user` is null when signed out (Better Auth, docs/auth.md).
- **Styling is UnoCSS only**: utilities and the shortcuts inline in
  `uno.config.ts` (no stylesheets, no `<style>`, no abstraction of the config
  into modules). Follow lj-website for page structure (`page` wrapper,
  `app-page-heading` title, `heading-2` sections) and replicator's `article-body`
  idiom for rendered-markdown typography (`chart-body`). Icons are Phosphor
  via `presetIcons` (`i-ph-…`). Classes used in `src/app.html` must be
  safelisted.
- **Helpers live in `src/lib/utils/`, one function per file** named after
  the function (replicator's `$utils` layout), and shared constants in
  `src/lib/constants/`. `#lib/val/` holds valibot schemas and their types
  only — a helper that a schema needs (like `songChangeValueError`) is a
  util the schema imports, never the other way round (Fallow flags cycles).
- **A remote form remembers its last values** for the life of the page
  (module state), so a popover that holds one calls `clearForm(form)` from
  `#lib/utils/clearForm` in `onbeforetoggle` when it opens (inputs fall back
  to their `.as(type, value)` defaults), and a form that stays on the page
  calls it plus `element.reset()` after a successful submit.
- **Transient feedback is a notification**, never a line of page content:
  `notify("Song settings saved")` from `#lib/state/notifications.svelte.js`
  (success evaporates in 4 s, errors stay until dismissed); the stack is
  rendered once in the root layout, fixed to a corner. Show a caught error with
  `errorMessage(e)` from `#lib/utils/errorMessage`: a remote function's
  `error(status, message)` reaches the client as an `HttpError` that is not an
  `Error` (`String(e)` is its JSON body).
- **House rules are machine-checked** (`fallow-rules.json`, wired in
  `.fallowrc.json`, run by `fallow audit` in CI with the findings in GitHub's
  code-scanning tab): no `$env/*` imports (varlock only), no form actions
  (`actions` exports), no zod/moment/lodash/dotenv/axios, and warnings for
  `$effect` and raw window/document listeners in components. Import
  boundaries: nothing in `src/lib` imports from `src/routes` except types;
  `src/lib/val` imports only val, utils and constants; constants import only
  constants and val. Suppress a single line with
  `// fallow-ignore-next-line policy-violation:stem-shovel-house-rules/<id> -- <reason>`.
- **Swamp holds the repeatable audits.** `extensions/behaviors/*.ts` are the
  behavior types (Deno code, type-checked with `~/.swamp/deno/deno check`,
  outside tsconfig, Oxlint and Fallow), `models/` the per-stage definitions,
  `workflows/` the workflows; all committed. `.swamp/` is the run data,
  gitignored. Create definitions and workflows with `swamp behavior create`
  / `swamp workflow create --json` (never by hand: swamp assigns the ids),
  validate before running, and run every swamp command as
  `bunx varlock run -- swamp …`. The schedules run in the long-lived
  `swamp serve` (the `swamp-serve-stem-shovel` user unit), which keeps
  each behavior type as it was when the unit started: after a change to
  a file in `extensions/behaviors/`, ask Kevin for a restart of that
  unit, or the schedule keeps running the old code while runs by hand
  pass (FINDINGS.md, 2026-12-16). The swamp skill (`~/.claude/skills/swamp`)
  has the CLI's own guidance; the section swamp manages at the top of this
  file is its, not ours.
- **`$effect` is a last resort, and every one says why.** Reach for
  `$derived` (writable), function bindings, `{@attach}`, `<svelte:window>`,
  prop-seeded state with `{#key}` or `onMount` first; an effect that
  remains (a canvas, an external engine or library, a timer, the popover
  API, a teardown) carries a `// why $effect: <which side effect>` comment
  alone on the line directly before it. The test beside
  `src/lib/utils/effectCallSites.ts` gates on it, `bun run audit:effects`
  lists every site, and the Fallow rule reminds (docs/testing.md "The
  $effect audit").
- **Tests go beside what they test** (`x.test.ts`, `X.svelte.test.ts`),
  import the runner from `vite-plus/test`, and mock the database, Blob and
  ffmpeg in server tests (docs/testing.md). Run `bun run test` before a
  push that touches logic. It runs as CI does, without varlock (the plugin
  is left out under Vitest), so a test that loads `#lib/server/db/index.js`
  (through `data.ts`, say) without mocking it fails here as it would
  there. Pure functions from server modules go in `src/lib/utils/` with
  their tests.
- **Server dependencies must be ESM.** Vercel's Node 24 launcher has refused
  CommonJS `require()` of ES modules at cold start; prefer ESM packages, and
  after a build check `.vercel/output/functions/*/node_modules`.
- **Machines: Effect UI decides, Svelte draws** (docs/machines.md; the
  pilot was the tuner, on Foldkit until 2026-12-09, and its gate in
  docs/foldkit-machines-design-2026-12-02.md was passed that day: a
  second machine is on hold until Kevin says). A tool may be backed by
  an Effect UI component with no view (`Component.define(...).logic(...)`)
  in `src/lib/machines/<tool>/` only when its hard bugs are state and
  time in the browser (contradictory states, a clock, something live
  held open) and the page already carries a machine or the tool is why
  people open it; the rest of the client keeps the Effect rule of
  2026-10-31 (docs/effect-adoption.md). Its component
  (`TunerMachine.svelte`) reads `machine.snapshot` from `createMachine`
  and sends events: no `$state` about the tool, no `$effect`, no
  decisions. Nothing outside `src/lib/machines/` imports a machine
  statically (only `createMachine.svelte`, a `<tool>/snapshot`
  and `import type`; `import { type X }` counts as static): the bridge's
  `load` imports it in the browser, and a test walks `src/` for it.
  `loadOn: "first-event"` where the tool is one thing among many on a
  page that mounts it at load (no page does today: the home page mounts
  the tuner through `LazyMount`, on the default); a host's `stop()`
  sends with `{ load: false }`. Live objects go in through `live`, which
  builds the machine's services (a Layer) around them; one is held open
  by a scoped Effect in a Subscription listed while the Model wants it,
  and the runtime closes it when the Subscription ends, on dispose and
  on a crash (no `onCrash`). `update` goes through the bridge's `trace`,
  or a crash in it is reported without its Model and Message. Every
  rule of `update` has a Story test (`effect/ui/testing`), and `init` is
  held to `snapshot.ts`. Effect UI is part of `effect`, which is pinned
  exactly; every `effect/ui` module is marked unstable, so an `effect`
  bump runs the machines' tests, and a break is absorbed in
  `defineMachine.ts`. Nothing lints the machines' conventions: Foldkit's
  lint plugin went with it.
- **Browser-only packages** (woof-editor) are imported dynamically in
  `onMount`; type imports are fine. `better-auth` is bundled into the server
  chunk (`ssr.noExternal`) because Vercel's tracer drops its `dist/`.
- **Blob pathnames are ID-based** (`accounts/<id>/songs/<id>/<stemId>[-vN].ext`)
  and never reused: Blob serves a 30-day cache header. Each stem also gets an
  AAC playback rendition (`…play-<stamp>.m4a`, `src/lib/server/transcode.ts`,
  `ffmpeg-static`); the player streams it, downloads use the source.
- **Background work goes through the jobs function.** Renditions, mixes,
  notes transcription and notation PDFs run in `POST /api/jobs` (its own
  Vercel function); page loads, remote functions and API routes only call
  the `schedule*` helpers in `src/lib/server/jobs.ts`. Never import
  `transcode.ts`, `mix.ts` (beyond `mixKeyOf`), `notes.ts` or
  `notationPdf.ts` from page code: they carry ffmpeg, tfjs and Verovio,
  and a page function's cold start is what users feel
  (docs/environment.md "Cold starts and the jobs function"). Decide on the
  row you already hold before scheduling (`songsWantingMix`,
  `songWantsNotes`), so a visit with nothing to do posts nothing.
- **Shipping a file with a function**: import it as JSON (Vite bundles it).
  The adapter traces from the filesystem root, so `process.cwd()` paths and
  static files are never packed, and the firewall's bot protection answers
  the function's own fetches of the site with a 429.
- **Measuring a cold start**: hit a fresh preview deployment's own URL twice
  (`vercel ls`); the first hit is cold. Keep server-side Sentry on
  `@sentry/node` without loader hooks.

## Working agreement

- **Three branches.** `dev` is where work lands and what the VM's dev
  server serves (it serves whatever is checked out, so keep `dev` checked
  out here); Kevin previews there. `staging` is the production-like test:
  Vercel builds it as a preview deployment at
  `https://staging.stemshovel.dev` (no deployment protection; the app's
  own sign-in gates it). `main` is production. Commit each completed
  change to `dev` and push it; merge `dev` into `staging`, and `staging`
  into `main`, only when Kevin says so. A push to `main` deploys
  production: watch the deployment and check the live pages afterwards.
  Kevin verifies interaction in a real browser; use `bun run shot` + Read
  for layout before reporting.
- Reference repos on GitHub: `lightning-jar/replicator` (patterns: remote
  functions, $val schemas, editors, screenshots) and `lightning-jar/lj-website`
  (look and feel, uno config, page structure). Read them with `gh api`.
- Releases: `/release <version>` (`.claude/skills/release/SKILL.md`).
  CHANGELOG.md is the full technical record; `RELEASES.md` is the
  user-facing record the `/releases` page renders (bundled at build
  time), carrying only what a user would notice (features, changes,
  fixes), never permissions, admin actions, security or architecture. A
  release writes its section at the top of both files.
- **A commit that fixes a bug report by hand** ends with the trailer
  `Fixes-Report: <report id>` (in the last paragraph, beside
  `Co-Authored-By:`); once it is on `main`, the daily report triage closes
  the report (docs/security.md "Closing a report").
- **FINDINGS.md** collects gotchas and insights about packages, browser
  APIs and tools as they surface: add an entry whenever one does, with
  where the lesson came from. Conventions go to this file or docs/;
  findings go there.
- Do not record in memory what the repo already documents.

## Agent tooling

What an agent gets in this repository is declared here, not in anyone's
personal Claude Code settings (the rule is in `~/projects/CLAUDE.md`,
"Agent tooling"):

- `.claude/settings.json`: the approval of the servers in `.mcp.json` (this project uses no plugins)
- `.mcp.json`: MCP servers: `playwright` (a headless browser); `svelte` (Svelte's documentation and autofixer); `varlock-docs-mcp` (Varlock's documentation: read it before changing `.env.schema` or how the environment is loaded)
- Fallow has no MCP server here: run it from the command line (`bunx fallow audit`), which is also what CI runs

Add or remove a tool by editing these files in a pull request. Never install
one at user level for this project's sake.
