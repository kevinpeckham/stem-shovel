/**
 * Closes open bug reports on a stage through the report triage's
 * token-gated route (docs/security.md "Report triage", "Closing a report"):
 * for a report that is fixed and released, or one that needs no fix. The
 * daily triage closes on its own only the reports its own merged pull
 * request fixed; this is the attended way for the rest. One POST a
 * report; the route changes only a bug report that is still open (never a
 * feature request, never back to open) and leaves an audit line on /admin.
 *
 *   bun run reports:close <id> [<id>…]                 # production, as complete (built)
 *   bun run reports:close <id> --status closed         # declined, a duplicate, not a bug
 *   bun run reports:close <id> --dry                   # say what would be sent; send nothing
 *   REPORTS_BASE=http://localhost:5173 bun run reports:close <id>
 *
 * Env: TRIAGE_WRITE_TOKEN (through varlock), sent as `x-triage-token`, and
 * SMOKETEST_TOKEN, the firewall's bypass header; both go to REPORTS_BASE's
 * own origin only (default production's) and a redirect is not followed.
 * Exits 0 when every report was closed, 1 when one was not, 2 on a bad
 * argument.
 */
import { closeTriageReport } from "../src/lib/utils/closeTriageReport";
import { reportCloseArgs } from "../src/lib/utils/reportCloseArgs";
import { smoketestHeaders } from "./lib/smoketestHeaders.mjs";

const args = reportCloseArgs(process.argv.slice(2));
if ("error" in args) {
	console.error(args.error);
	console.error("usage: reports:close <id> [<id>…] [--status complete|closed] [--dry]");
	process.exit(2);
}
const base = process.env.REPORTS_BASE ?? "https://www.stemshovel.com";
let origin: string;
try {
	origin = new URL(base).origin;
} catch {
	console.error(`REPORTS_BASE is not a URL: ${JSON.stringify(base)}`);
	process.exit(2);
}
console.log(`stage: ${origin}`);
let failed = 0;
for (const id of args.ids) {
	if (args.dry) {
		console.log(`${id}  would be set to ${args.status} (--dry: nothing sent)`);
		continue;
	}
	const result = await closeTriageReport({
		base: origin,
		id,
		status: args.status,
		token: process.env.TRIAGE_WRITE_TOKEN,
		headers: smoketestHeaders(`${origin}/api/triage/reports`, origin),
	});
	if (result.ok) console.log(`${id}  ${args.status}`);
	else {
		failed++;
		console.error(`${id}  not closed: ${result.error}`);
	}
}
process.exit(failed ? 1 : 0);
