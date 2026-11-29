/**
 * The bug reports or feature requests a stage holds, read-only (the
 * `bug_report` table, what /admin/bug-reports and /admin/feature-requests
 * show): for reading in a terminal, or for handing to an agent that cannot
 * reach the stage (production's database answers only from Kevin's machine).
 *
 *   bun run db:bug-reports                    # the open bug reports of the stage varlock resolves
 *   bun run db:feature-requests               # the open feature requests (the same script with --features)
 *   APP_ENV=preview bun run db:bug-reports    # staging
 *   bun run db:bug-reports --all              # every status, not only open
 *   bun run db:feature-requests --approved    # only the requests approved for the public page
 *   bun run db:bug-reports --who              # with who reported each and the address they offered
 *   bun run db:bug-reports --json out.json    # the same rows as JSON, for a script
 *
 * Open ones first, newest first within a status. Names and email addresses
 * are left out unless --who asks for them, so the output can be pasted
 * where a person's address should not go; the report's own words and the
 * page it was filed from are printed as written. Changes nothing.
 */
import { createClient } from "@libsql/client";
import { writeFileSync } from "node:fs";
import { bugReportArgs } from "../src/lib/utils/bugReportArgs";
import { type BugReportDigestRow, bugReportDigest } from "../src/lib/utils/bugReportDigest";
import { libsqlUrl } from "../src/lib/utils/libsqlUrl";

const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN } = process.env;
if (!TURSO_DATABASE_URL || !TURSO_AUTH_TOKEN)
	throw new Error("TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are not set (run via `varlock run`)");

const parsed = bugReportArgs(process.argv.slice(2));
if ("error" in parsed) {
	console.error(parsed.error);
	console.error("usage: db:bug-reports [--features] [--all] [--approved] [--who] [--json <file>]");
	process.exit(2);
}
const { kind, all, approved, who, jsonFile } = parsed;

const client = createClient({ url: libsqlUrl(TURSO_DATABASE_URL), authToken: TURSO_AUTH_TOKEN });
console.log(`database: ${new URL(libsqlUrl(TURSO_DATABASE_URL)).host}`);

const result = await client.execute({
	sql: `select r.id, r.kind, r.status, r.priority, r.title, r.body, r.page_url, r.user_agent,
			r.response, r.flags, r.created_at, r.approved_at, r.contact_email,
			u.name as reporter_name, u.email as reporter_email,
			coalesce((select sum(v.value) from bug_report_vote v where v.report_id = r.id), 0) as score
		from bug_report r left join user u on u.id = r.user_id
		where r.kind = ?
			${all ? "" : "and r.status = 'open'"}
			${approved ? "and r.approved_at is not null" : ""}
		order by case r.status when 'open' then 0 when 'complete' then 1 else 2 end, r.created_at desc`,
	args: [kind],
});

const str = (v: unknown) => (typeof v === "string" ? v : "");
const rows: BugReportDigestRow[] = result.rows.map((r) => {
	const name = str(r.reporter_name);
	const email = str(r.reporter_email);
	return {
		id: str(r.id),
		kind: str(r.kind),
		status: str(r.status),
		priority: str(r.priority) || null,
		title: str(r.title),
		body: str(r.body),
		pageUrl: str(r.page_url),
		userAgent: str(r.user_agent),
		response: str(r.response),
		flags: str(r.flags),
		score: Number(r.score),
		createdAt: Number(r.created_at),
		approvedAt: r.approved_at === null ? null : Number(r.approved_at),
		...(who
			? {
					reporter: name || email ? `${name}${email ? ` (${email})` : ""}`.trim() : null,
					contactEmail: str(r.contact_email) || null,
				}
			: {}),
	};
});

const what = `${all ? "" : "open "}${approved ? "approved " : ""}${kind === "bug" ? "bug report" : "feature request"}`;
console.log(`${rows.length} ${what}${rows.length === 1 ? "" : "s"}\n`);
if (rows.length > 0) console.log(bugReportDigest(rows, { now: Date.now() }));
if (jsonFile) {
	writeFileSync(jsonFile, `${JSON.stringify({ kind, all, approved, rows }, null, "\t")}\n`);
	console.log(`\nwrote ${jsonFile}`);
}
