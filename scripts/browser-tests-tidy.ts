/**
 * Clears what a run of the browser tests leaves in the DEV database that no
 * spec removes (docs/testing.md, "Browser tests"): the inbox notifications
 * its saves and uploads raise for the members of the bot's accounts, about
 * twenty a run, which a nightly run would pile up by the hundred.
 *
 *   bun run e2e:tidy --since <ms since the epoch> [--apply]
 *
 * Deletes the notifications created since `--since` in the accounts the
 * Screenshot Bot belongs to; without `--apply` it only counts them. It
 * refuses any database that is not the dev stage's (its host must say
 * `-dev-`): staging and production are never touched. The session specs'
 * own clean-up (every session on the bot account's Sessions page) is
 * theirs, not this script's.
 */
import { createClient } from "@libsql/client";
import { libsqlUrl } from "../src/lib/utils/libsqlUrl";

const BOT_EMAIL = "screenshot-bot@stem-shovel.com";
const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN } = process.env;
if (!TURSO_DATABASE_URL || !TURSO_AUTH_TOKEN)
	throw new Error("TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are not set (run via `varlock run`)");
const host = new URL(libsqlUrl(TURSO_DATABASE_URL)).host;
if (!host.includes("-dev-"))
	throw new Error(`${host} is not the dev database: the browser tests' tidy-up runs on dev only`);

const at = process.argv.indexOf("--since");
const since = at > 0 ? Number(process.argv[at + 1]) : Number.NaN;
// A run is under an hour: a `since` older than a day is a mistake, not a run.
if (!Number.isFinite(since) || Date.now() - since > 24 * 3600_000 || since > Date.now())
	throw new Error(
		"usage: bun run e2e:tidy --since <ms since the epoch, within the last day> [--apply]",
	);
const apply = process.argv.includes("--apply");

const client = createClient({ url: libsqlUrl(TURSO_DATABASE_URL), authToken: TURSO_AUTH_TOKEN });
const scope = `created_at >= ? and account_id in (select m.account_id from account_member m join user u on u.id = m.user_id where u.email = ?)`;
const found = await client.execute({
	sql: `select count(*) as n from notification where ${scope}`,
	args: [since, BOT_EMAIL],
});
const count = Number(found.rows[0]?.n ?? 0);
if (apply && count > 0)
	await client.execute({
		sql: `delete from notification where ${scope}`,
		args: [since, BOT_EMAIL],
	});
console.log(
	JSON.stringify({
		database: host,
		since: new Date(since).toISOString(),
		notifications: count,
		deleted: apply ? count : 0,
	}),
);
