# Authentication

Better Auth, following replicator's setup, with email + password. Viewing is
public by URL; editing needs a signed-in member.

- **Server**: `src/lib/auth.ts` — `betterAuth()` with the Drizzle adapter over
  our schema. This app's tenant table is `account`, so Better Auth's
  provider-link model is mapped to `auth_account` (`account.modelName`).
  Tables: `user` (Better Auth's core shape + `isActive`), `session`,
  `auth_account`, `verification`. `baseURL` is unset in dev (several origins)
  and pinned to the production URL otherwise; `trustedOrigins` lists the dev
  VM's names and Vercel previews.
- **Client**: `src/lib/auth-client.ts` — `createAuthClient()` from
  `better-auth/svelte`, no baseURL (defaults to the page origin). Pages call
  `authClient.signIn.email` / `signUp.email` and then `refreshAll()`.
- **Hook**: `src/hooks.server.ts` resolves the session into `locals.user`
  (null when signed out) and `locals.memberships`, then hands the request to
  `svelteKitHandler` so `/api/auth/*` is served.
- **Routes**: `/sign-in`, `/sign-in/link` (where an emailed sign-in link
  lands, below), `/sign-up`, `/forgot-password`, `/reset-password`
  (from the emailed link, `?token=`), `/verify-email` (where verification
  links land, `?verified=1` or `?error=`), `/invite/[token]`. Signing out is
  the `signOut` remote form, a POST from the nav.
- **Email** goes through Resend (`src/lib/server/email.ts`, templates
  rendered by `lib/utils/renderEmail.ts`) as `no-reply@RESEND_MAIL_DOMAIN`.
  Sign-in needs a verified address: `requireEmailVerification`, the link
  sent on sign-up and again at the sign-in wall, `autoSignInAfterVerification`.
  Password reset is Better Auth's flow (`requestPasswordReset` →
  `resetPassword`); finishing a reset also marks the address verified, which
  is how a user created outside sign-up gets in. Migration 0021 marked every
  user that existed before verification as verified.
- **Invitations** (`invitation` table): owners and admins invite an address
  with a role from account settings; the email carries `/invite/<token>`
  (14-day expiry). Accepting needs a signed-in user whose address matches and
  creates the membership; the settings page lists and revokes pending ones.
  Someone who already has a sign-in also finds the invitation at the top of
  their dashboard with a Join button (`invitationsForUser`,
  `DashboardInvitations.svelte`): the same `acceptInvitation` form, matched
  on the address, which is theirs because sign-in needs it verified.
- **Several accounts per user**: memberships carry a role each. The
  "current" account for neutral pages (home, docs, admin, the `/projects`
  and `/settings` shortcuts, the post-verification landing) is the
  `current_account` cookie, set whenever a member opens an account's pages,
  else the first account they own, else the first membership
  (`src/lib/server/currentAccount.ts`). `/accounts` lists a user's accounts
  with roles and lets them leave (never the last owner). In account
  settings owners change any role (that is how ownership is handed over)
  and remove anyone; admins set members and remove non-owners. Roles
  are owner, admin and member (`MEMBER_ROLES`); a **viewer** is not an
  account role but a person on one project (below).
  Anyone who belongs to an account can start another of their own (`createAccount`,
  owner role, from the menu or `/accounts`). Signing up through an invitation or
  an account's invite code joins that account only — the personal workspace is created only for a new-account
  code or a user made outside sign-up.
- **People on a project** (`project_member`, migration 0059; `docs/data-model.md`):
  besides the account's owners and admins, who are on every project, a
  project carries the account members added to it (role `member`) and
  **viewers** invited from outside the account (role `viewer`: they see
  the project's private work and comment, edit nothing, take no seat; the
  seat count in `memberHeadroom` is the account's members). A viewer is
  invited by email from the project's settings by anyone who may edit the
  project (`inviteProjectViewer`; the invitation carries `project_id` and
  accepting adds the project row, not an account membership, and a
  newcomer still gets a workspace of their own). A **restricted** project
  (`project.is_restricted`, the People section of its settings) opens only
  to the people added to it, the account's owners and admins, and share
  links; other members of the account do not see it and cannot edit it.
  The pure rules are `canViewProject`, `canViewSong`, `canEditProject` and
  `canCommentProject` in `src/lib/server/viewAccess.ts`, fed a `Viewer`
  (account role plus project roles, looked up once in
  `[account]/+layout.server.ts`); the project and song pages narrow the
  layout's `canEdit` with them. Mutations go through `memberOf`, which
  passes owners and admins, requires a member of a restricted project to
  have been added, and with `viewers` admits a project viewer as a
  membership with role "viewer". Migration 0059 turned every account
  viewer into a viewer on each of the account's projects and revoked
  viewer invitations and codes.
- **Privacy** (`project.is_private`, `song.is_private`, migration 0028):
  everything is public by default; any member makes a project or a
  song private from its settings (a private project makes every song in it
  private). Private means a signed-in member of the account, or a visitor
  carrying an open **share link** code. `share_link` rows (any member makes
  them, for one song, one project or one session recording; note,
  optional expiry and use limit, revocable) are 12-character codes; the link is the page URL plus
  `?share=<code>`. `[account]/+layout.server.ts` validates an arriving code,
  counts the use, stores it in the `share` cookie (30 days, up to ten
  codes) and hands the open grants to the loaders, which decide with the
  pure rules in `src/lib/server/viewAccess.ts`; the mix endpoint applies the
  same rule from the cookie. A share link grants viewing only. Refusals are
  403s rendered by `src/routes/+error.svelte` with a sign-in button. Private
  projects are left out of the projects list for anyone who cannot open
  them; private songs likewise on the project page. Share-by-email on a
  private song mints a viewing link for the recipient. A private song's
  files live in the private Blob store and reach the browser only as
  presigned URLs (docs/uploads-and-blob.md), so a direct file URL is no
  back door.
- **Sign-up mode** (`signUpMode` app setting, `/admin/sign-up`, read by
  the root layout as `signUpOpen` and cached 15 s per instance): "open"
  (the default when unset) lets anyone create a free account, and the
  front, pricing, sign-up and waitlist pages say so; "invite" brings the
  waitlist back everywhere. The sign-up page has a plan step (only Free
  today, from `PLAN_LIMITS`) whose terms checkbox (`/docs/plan-terms`, a
  seeded user doc) must be ticked: the hook refuses without
  `acceptPlanTerms: "yes"` and records `user.plan_terms_accepted_at`
  (migration 0058). An invitee skips the plan step and ticks the terms in
  the form.
- **Invite-only sign-up** (`src/lib/server/signUpGate.ts`, run from Better
  Auth's `user.create.before` hook in `src/lib/auth.ts`): the sign-up
  request must carry an invitation token (`/sign-up?invite=<token>`, where
  the invitation page sends a newcomer; the address is locked to the
  invitation's) or an invite code (`/sign-up?code=…` or typed). The hook
  refuses with a 400 and a reason — not a 403, which the sign-up route
  turns into a fake success as its duplicate-email cover. The
  `create.after` hook then joins the inviting account (accepts the
  invitation or counts a use of the code) besides creating the personal
  one. Users made outside sign-up (seed, scripts) have no request context
  and pass.
- **System admin** (`user.is_system_admin`, migration 0024): the operator
  of the app, set only by `bun run db:system-admin <email>` (`--remove` to
  undo), never from a request. `/admin` (404 for everyone else, so it is not
  advertised) lists every account with its members, songs and storage,
  every user (with suspend — signs them out and blocks sign-in via the
  `isActive` check in `hooks.server.ts`, up to the session cookie cache's
  minute — reactivate, and delete, which cascades their sessions,
  memberships and comments and removes an account they alone belonged to
  only when it has no projects), and suspends, reactivates or deletes **accounts** (suspended: every page
  under it is a 403 for everyone and its memberships count as none, so
  mutations and uploads close; deleted: every row and every Blob file of
  the account go, members keep their users), and mints **new-account
  invite codes**: `invite_code` rows
  with no `account_id`, which open sign-up without joining anything — the
  newcomer gets only their own workspace. `requireSystemAdmin` in
  `src/lib/server/access.ts` guards the page and `src/lib/remote/admin.remote.ts`.
- **Analytics** (`/admin/analytics`, where `/admin` opens; the same counts
  head the Accounts and Users lists, which filter by them): how many
  accounts and users there are, each in exactly one group
  (`utils/activityGroup.ts`, the days in `constants/activity.ts`).
  **Activated** is an account with any saved work (the tables in
  `server/savedWork.ts`: a new kind of saved thing joins that list), or a
  user who made something or was back a day or more after signing up (a
  bandmate who only listens). Not activated: **new** for 14 days, then
  **never activated**. Activated: **active** when used within 30 days,
  else **dormant**; an account is used when any member uses the app, in
  any of their accounts. Last use is the latest of
  `user.last_active_at` (migration 0130; `server/noteActivity.ts` writes
  it from `hooks.server.ts`, at most hourly, since a session outlives its
  sign-in by weeks), their sessions, their dashboard visit and their
  newest work, so people from before the column are placed too. Suspended
  ones stay in their group; the Screenshot Bot is in none.
- **Super admin** (`user.is_super_admin`, migration 0030): acts as owner
  of every account, audited; docs/security.md has the details.
- **Invite codes** (`invite_code` table, migration 0023): owners and admins
  generate them in account settings with a role, an optional note, a use
  limit (blank = unlimited) and an expiry (never / 7 / 30 / 90 days), copy
  the code or its sign-up link, and revoke them; the list shows uses and
  whether a code is open, used up, expired or revoked. Codes are 12
  characters from an alphabet without 0/O/1/I/L, shown in groups of four;
  `normalizeInviteCode` makes case and separators irrelevant.
- **Share by email**: members send a song's public link with a note from the
  paper-plane button in the song header (`shareSong` command, a few per
  minute per user).
- **New users get their own account**: the `user.create.after` hook creates
  an `account` named after them (slug from the name, made unique) and an
  `owner` membership. Others join through invitations (below).
- **Existing users** (the seeded owner predates sign-in) get a credential
  with `PASSWORD='…' bun run db:set-password <email>`; the script hashes with
  Better Auth's own hasher and writes the `auth_account` row.
- **Screenshot bypass**: a request with the `x-preview-token` header (or
  `preview_token` cookie) equal to `PREVIEW_AUTH_TOKEN` is the Screenshot Bot
  user, checked before the session (`src/lib/server/previewAuth.ts`,
  docs/agent-screenshots.md). Fail-closed when the variable is unset.
- **Two-factor (TOTP)**, replicator's setup: Better Auth's `twoFactor`
  plugin (issuer "Stem Shovel", 6 digits / 30 s, ten 8-character backup
  codes, a 30-day trust-device cookie) with the `two_factor` table and
  `user.two_factor_enabled` (migration 0035). The user drives it from the
  browser: `/settings/security` (enable with password → QR from the
  `totpURI` + backup codes → first code; disable; new codes) through
  `authClient.twoFactor.*`; the server only sends the "it changed" email
  (`notifyTwoFactorChanged` in `security.remote.ts`). Sign-in with it on
  answers `twoFactorRedirect` instead of a session, and the sign-in page
  goes to `/verify-2fa?next=…`, where a TOTP or backup code completes the
  session. `locals.user.twoFactorEnabled` mirrors the flag; the Screenshot
  Bot has none. After sign-in (and after the 2FA step) the person lands on
  `?next=` when a page sent them, else on `/dashboard`
  (docs/dashboard-plan.md; `safeNext(next, "/dashboard")` on both pages). The plugin rate-limits `/two-factor/*` (3 per 10 s) and
  locks after repeated failures.
- **Passkeys** (WebAuthn): `@better-auth/passkey` with the `passkey` table
  (migration 0057; columns named as the plugin's fields, since the Drizzle
  adapter maps by property). `rpID` is the domain a credential is bound to:
  `stemshovel.com` in production (www and the bare domain share keys),
  `staging.stemshovel.dev` on the preview, the proxy name
  `stem-shovel.bench.lj.dev` in dev; the origin is checked against the request
  (gated by `trustedOrigins`). `residentKey: "preferred"` asks for a
  discoverable credential so `/sign-in` can offer "Sign in with a passkey"
  and browser autofill (`autocomplete="username webauthn"`, conditional
  mediation on mount) with no email typed. A passkey sign-in makes a full
  session with no two-factor step (the device verified the person). The
  Security page lists the user's passkeys (`listPasskeys` in data.ts),
  adds one through `authClient.passkey.addPasskey({ name })` and removes
  through `deletePasskey`; `notifyPasskeyChanged` sends the "added" or
  "removed" email. Deleting a user removes their passkeys (cascade.ts).
- **Sign-in links** (2026-12-12; the approved request for a magic link):
  Better Auth's `magicLink` plugin. The sign-in page's **Email me a
  sign-in link** takes the address alone (`authClient.signIn.magicLink`,
  `callbackURL` the page's `next`) and then says the same thing whoever
  asked. What is mailed is decided after the response
  (`deliverSignInLink` in `src/lib/server/magicLink.ts`, run through
  `background`, so the request neither waits on the mailer nor tells by
  its timing who has an account), by `utils/magicLinkPlan.ts`:
  - **A verified, active user with one-step sign-in** gets the link. It
    works once, for `SIGN_IN_LINK_MINUTES` (15), and the token is stored
    hashed (`storeToken: "hashed"`, in `verification`; no migration).
  - **Nobody, or a suspended user**: no mail.
  - **An unverified user** gets the verification link (the one the
    sign-in wall sends: opening it verifies and signs in). Never the
    sign-in link: the plugin treats one opened by an unverified user as
    the first proof of the inbox and deletes every credential the user
    had before it, the password included
    (`revokeUnprovenAccountAccess`).
  - **A user with two-factor on** gets a note and no link. The
    two-factor plugin challenges `/sign-in/email` only; a magic link
    makes a full session with no code, so the inbox alone would be
    enough. They sign in with password and code, or a passkey. (One
    gap, accepted: a link asked for in the fifteen minutes before
    two-factor is switched on still works.)
  - **Existing users only** (`disableSignUp`): the sign-up gate and the
    plan terms run on `/sign-up/email` alone, so a link that made users
    would walk round invite-only mode.
  - **Limits**: the plugin's own, five a minute by client address on
    asking and verifying, and three per quarter hour per user in
    `deliverSignInLink` (`rateLimited`), since an inbox can be asked for
    from many addresses.
    The emailed link does not sign in by itself. The plugin's own address
    spends the token on a GET, and a mail scanner that opens every link
    would spend it first, so `utils/signInLinkUrl.ts` rewrites it to
    `/sign-in/link?token=…&next=…`. That page's load moves the token into
    an HttpOnly cookie (`sign_in_link`, the link's fifteen minutes) and
    redirects to itself without it, so no page that runs scripts (Sentry,
    analytics) has the token in its address; it then shows one button, the
    `useSignInLink` remote form, which sends the browser to
    `/api/auth/magic-link/verify` with the token, `callbackURL` (the
    `next`, the dashboard by default) and `errorCallbackURL`. A spent,
    expired or made-up token comes back to `/sign-in?link=expired`, which
    says so. A visitor already signed in goes straight on and the token is
    left unused. Not `auth.api.magicLinkVerify` from the form: with no
    fixed `baseURL` (dev, staging) a direct call fails (FINDINGS.md). A
    link sign-in is a full session, as a passkey's is. Tests:
    `magicLinkPlan.test.ts`, `signInLinkUrl.test.ts`,
    `readSignInLink.test.ts`, `magicLink.test.ts`,
    `sign-in/link/+page.server.test.ts`, `auth.remote.test.ts`,
    `tests/e2e/sign-in-link.spec.ts`; the path through a real token was
    walked on dev with one planted for the Screenshot Bot.
- **Changing the sign-in email** (2026-11-05): Better Auth's `changeEmail`
  (`user.changeEmail` in `src/lib/auth.ts`), driven from `/settings/security`
  through `authClient.changeEmail({ newEmail, callbackURL })`. With the
  current address verified (every signed-in user's is), the plugin sends a
  confirmation link to the current address (`sendChangeEmailConfirmation` →
  `sendChangeEmailConfirmEmail`), whose click sends a verification link to
  the new address (the same `sendVerificationEmail` as sign-up), whose click
  updates `user.email`, keeps it verified and refreshes the session cookie;
  both clicks land on `/settings/security?email=1` (a bad token lands with
  `?error=`). The page keeps the requested address in localStorage so the
  landing can say "now open the link we sent to the new address" after the
  first click and "your sign-in email is now …" after the second; another
  browser gets a generic line. A new address another user holds gets a
  silent success from the plugin (no mail, no error), so the form never
  tells who has an account. Memberships hang off the user id, so nothing
  else changes; `locals.user.email` follows the session.
- **The beta waitlist** (`waitlist_signup`, `waitlist.remote.ts`,
  `WaitlistForm.svelte` on the front page and `/waitlist`): an address joins
  with an optional name and a separate, off-by-default consent to
  project-update email; a confirmation email (double opt-in) carries
  `/waitlist/confirm/<token>`, and every waitlist email carries
  `/waitlist/manage/<token>` to change the consent or leave. A honeypot field
  and per-address and per-IP rate limits keep bots out. Confirmed entries
  are invited from `/admin/waitlist`: a single-use, 30-day new-account
  invite code is made and emailed, and the entry keeps the code. Waitlist
  mail (confirmation, invite) is transactional and always sent; project
  updates are not sent by the app yet — the consent is stored for when they
  are.
- **Not yet**: changing the email address, removing members, sending project updates.
  GitHub OAuth needs an OAuth app; add `socialProviders.github` when there
  is one.
- **Env**: `BETTER_AUTH_SECRET` (in the 1Password environment; a random
  32-byte value). Dev gets one in `.env.local`.
- **Build**: `better-auth` is bundled into the server chunk
  (`ssr.noExternal` in `vite.config.ts`) because Vercel's file tracer
  resolves the package to its package.json alone and never copies `dist/`;
  its dependencies trace normally. It is pure ESM, so bundling is safe.

Access rules live in `src/lib/server/access.ts`: `requireUser` (401),
`requireSignedIn` (redirect), `requireMember` / `memberOf` (404 for
non-members, deriving the account from the entity), `canEdit` (UI only).
