/**
 * Report scan: the first half of the report triage (docs/security.md
 * "Report triage"). Reads production's open bug reports and the open
 * feature requests a system admin approved, newest first, through the
 * token-gated `GET /api/triage/reports`, and prints a summary;
 * scripts/report-triage.ts reads the --json file. Read-only: one GET, and
 * no report carries who filed it.
 *
 *   bun run reports:scan                          # production's, printed
 *   bun run reports:scan --json scan.json         # and written for reports:triage
 *   REPORTS_BASE=https://staging.stemshovel.dev bun run reports:scan
 *   bun run reports:scan --db --json scan.json    # from the database varlock resolves (dev on the VM)
 *
 * Env: TRIAGE_READ_TOKEN (through varlock), sent as `x-triage-token`, and
 * SMOKETEST_TOKEN, the firewall's bypass header (scripts/lib/smoketestHeaders.mjs);
 * both go to REPORTS_BASE's own origin only (default production's), and a
 * redirect is not followed, so neither can leave it. `--db` needs
 * TURSO_DATABASE_URL and TURSO_AUTH_TOKEN instead and runs the endpoint's
 * own query (src/lib/constants/triageReportsSql.ts), which is how the
 * pipeline is tried before the endpoint is live. The file:
 * `{ source, generatedAt, bugs, features }`, source the origin or
 * `db:<host>`. Exits 0, 1 on a failed fetch or a response of the wrong
 * shape, 2 on a bad argument or a missing token.
 */
import { createClient } from "@libsql/client";
import { writeFileSync } from "node:fs";
import * as v from "valibot";
import { TRIAGE_REPORTS_SQL } from "../src/lib/constants/triageReportsSql";
import { libsqlUrl } from "../src/lib/utils/libsqlUrl";
import { reportScanArgs } from "../src/lib/utils/reportScanArgs";
import { triageScanOf } from "../src/lib/utils/triageScanOf";
import {
	type TriageScan,
	type TriageScanFile,
	TriageScanSchema,
} from "../src/lib/val/TriageScanSchema";
import { smoketestHeaders } from "./lib/smoketestHeaders.mjs";

function fail(message: string, code: number): never {
	console.error(message);
	process.exit(code);
}

const parsed = reportScanArgs(process.argv.slice(2));
if ("error" in parsed) {
	console.error(parsed.error);
	fail("usage: reports:scan [--db] [--json <file>]", 2);
}

async function fromDb(): Promise<{ source: string; scan: TriageScan }> {
	const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN } = process.env;
	if (!TURSO_DATABASE_URL || !TURSO_AUTH_TOKEN)
		fail("TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are not set (run via `varlock run`)", 2);
	const url = libsqlUrl(TURSO_DATABASE_URL);
	const client = createClient({ url, authToken: TURSO_AUTH_TOKEN });
	const result = await client.execute(TRIAGE_REPORTS_SQL);
	const rows = result.rows.map((r) => ({ ...r }) as Record<string, unknown>);
	const { host, protocol } = new URL(url);
	return {
		source: `db:${host || protocol.replace(/:$/, "")}`,
		scan: triageScanOf(rows, Date.now()),
	};
}

/** The scan, checked against the shape reports:triage trusts; what is wrong, else. */
function checked(scan: unknown, where: string): TriageScan {
	const result = v.safeParse(TriageScanSchema, scan);
	if (!result.success)
		fail(
			`${where} gave a scan of the wrong shape: ${result.issues
				.slice(0, 3)
				.map((i) => `${v.getDotPath(i) ?? "(root)"}: ${i.message}`)
				.join("; ")}`,
			1,
		);
	return result.output;
}

async function fromEndpoint(): Promise<{ source: string; scan: TriageScan }> {
	const token = process.env.TRIAGE_READ_TOKEN;
	if (!token) fail("TRIAGE_READ_TOKEN is not set (run through varlock: bun run reports:scan)", 2);
	const base = process.env.REPORTS_BASE ?? "https://www.stemshovel.com";
	let url: URL;
	try {
		url = new URL("/api/triage/reports", base);
	} catch {
		fail(`REPORTS_BASE is not a URL: ${JSON.stringify(base)}`, 2);
	}
	let res: Response;
	try {
		res = await fetch(url, {
			headers: {
				"x-triage-token": token,
				accept: "application/json",
				...smoketestHeaders(url.href, base),
			},
			// A redirect could point anywhere; the token must not follow it.
			redirect: "manual",
		});
	} catch (e) {
		fail(`GET ${url.href} failed: ${e instanceof Error ? e.message : String(e)}`, 1);
	}
	if (res.status !== 200)
		fail(
			`GET ${url.href} answered ${res.status}${res.status === 404 ? " (the token is wrong, or TRIAGE_READ_TOKEN is not set on that stage)" : ""}`,
			1,
		);
	let json: unknown;
	try {
		json = await res.json();
	} catch {
		fail(`GET ${url.href} answered something that is not JSON`, 1);
	}
	return { source: url.origin, scan: checked(json, `GET ${url.href}`) };
}

const got = parsed.db ? await fromDb() : await fromEndpoint();
const source = got.source;
const scan = checked(got.scan, source);
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const line = (r: TriageScan["bugs"][number]) =>
	`  ${r.id}  ${day(r.createdAt)}  ${r.title.length > 70 ? `${r.title.slice(0, 69)}…` : r.title}`;
console.log(`source: ${source}`);
console.log(`${scan.bugs.length} open bug report(s)`);
for (const r of scan.bugs) console.log(line(r));
console.log(`${scan.features.length} open approved feature request(s)`);
for (const r of scan.features) console.log(line(r));
if (parsed.jsonFile) {
	const file: TriageScanFile = { source, ...scan };
	writeFileSync(parsed.jsonFile, `${JSON.stringify(file, null, "\t")}\n`);
	console.log(`wrote ${parsed.jsonFile}`);
}
