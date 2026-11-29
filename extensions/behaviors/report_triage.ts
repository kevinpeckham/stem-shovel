/**
 * Swamp behavior type for the report triage (docs/security.md "Report
 * triage"), the sibling of sentry_triage.ts: `scan` reads production's open
 * bug reports and approved feature requests through the token-gated
 * endpoint and records the list as data, and `triage` scans, then has
 * scripts/report-triage.ts diagnose the newest bug reports with a read-only
 * headless Claude Code, open a draft pull request against dev for a fix its
 * rules allow, add approved requests to docs/backlog.md by pull request and
 * email the owner one digest (the script holds the rules and the ledger
 * under .report-triage/). Each record is a `triage` resource with its
 * Markdown report and proposed patch as files, and the day's digest is a
 * file too, so `swamp data query` and the reports show what each day found.
 *
 * Reports are written by any signed-up user and are private: the `scan`
 * resource keeps ids, kinds, dates and scores only (no title, body or
 * page), and the `triage` resource the agent's own summary and the outcome;
 * the Markdown report, which quotes the report, stays a local file beside
 * the run data (.swamp/ is gitignored, like the ledger).
 *
 * The scripts resolve their env through varlock (`bun run …`), so this file
 * carries no secrets and needs no vault. Swamp runs extensions on its own
 * Deno; `Deno` and `npm:` specifiers are right here and nowhere else in the
 * repo (tsconfig, oxlint and Fallow leave extensions/ alone).
 */
import { z } from "npm:zod@4";

const GlobalArgsSchema = z.object({
	base: z
		.string()
		.default("https://www.stemshovel.com")
		.describe("The stage whose reports are read (REPORTS_BASE; its /api/triage/reports)"),
	maxReports: z
		.number()
		.int()
		.positive()
		.default(5)
		.describe("How many bug reports one triage run diagnoses, newest first"),
	model: z.string().default("claude-opus-5-5").describe("The model the diagnosis runs on"),
	ledger: z
		.string()
		.default(".report-triage")
		.describe(
			"Where the records live, relative to the repo (gitignored); a report with a record is not diagnosed again",
		),
	openPullRequests: z
		.boolean()
		.default(true)
		.describe(
			"false adds --no-pr: diagnose and record only, a fix kept as a proposed patch and the backlog lines printed, not pushed",
		),
	sendEmail: z
		.boolean()
		.default(true)
		.describe("false adds --no-email: the digest is written under the ledger, not sent"),
});
type GlobalArgs = z.infer<typeof GlobalArgsSchema>;

/** One report of the scan, reduced to what is not private. */
const ReportRefSchema = z.object({
	id: z.string(),
	kind: z.enum(["bug", "feature"]),
	priority: z.string().nullable(),
	score: z.number(),
	createdAt: z.number(),
	approvedAt: z.number().nullable(),
});

/** What `bun run reports:scan --json` writes, without the reports' words. */
const ScanSchema = z.object({
	source: z.string(),
	generatedAt: z.number(),
	bugCount: z.number().int().describe("Open bug reports"),
	featureCount: z.number().int().describe("Open feature requests approved for the public page"),
	bugs: z.array(ReportRefSchema),
	features: z.array(ReportRefSchema),
});
type Scan = z.infer<typeof ScanSchema>;

/** One record `reports:triage` wrote: the agent's verdict and what the script made of it. */
const TriageSchema = z.object({
	id: z.string(),
	diagnosedAt: z.string(),
	model: z.string(),
	priority: z.enum(["urgent", "high", "medium", "low"]),
	verdict: z.enum(["fix", "needs-input", "no-action"]),
	confidence: z.enum(["high", "medium", "low"]),
	summary: z.string().describe("The defect in the agent's own words"),
	outcome: z
		.enum(["pr", "proposed", "needs-input", "no-action"])
		.describe(
			"pr: a draft pull request against dev; proposed: a fix not opened (notOpenedBecause says why)",
		),
	notOpenedBecause: z.string().optional(),
	branch: z.string().optional(),
	pr: z.string().optional().describe("The draft pull request's URL"),
	patch: z.string().optional().describe("The proposed diff, as a file beside the record"),
	patchFiles: z.array(z.string()).optional(),
	warnings: z.array(z.string()).default([]),
	costUsd: z.number().optional(),
	durationMs: z.number().optional(),
});

type Logger = {
	info(msg: string, ...args: unknown[]): void;
	warning(msg: string, ...args: unknown[]): void;
};
type Context = {
	signal: AbortSignal;
	repoDir: string;
	globalArgs: GlobalArgs;
	logger: Logger;
	writeResource: (
		specName: string,
		name: string,
		data: Record<string, unknown>,
	) => Promise<{ name: string }>;
	createFileWriter: (
		specName: string,
		name: string,
	) => { writeText: (text: string) => Promise<{ name: string }> };
};

/** Runs one of the package scripts in the repo, REPORTS_BASE set, and returns its exit code and output. */
async function runScript(
	context: Context,
	script: string,
	args: string[],
): Promise<{ code: number; stdout: string; stderr: string }> {
	context.logger.info("Running bun run {script} {args}", { script, args: args.join(" ") });
	const out = await new Deno.Command("bun", {
		args: ["run", script, ...args],
		cwd: context.repoDir,
		env: { REPORTS_BASE: context.globalArgs.base },
		stdout: "piped",
		stderr: "piped",
		signal: context.signal,
	}).output();
	const decoder = new TextDecoder();
	return { code: out.code, stdout: decoder.decode(out.stdout), stderr: decoder.decode(out.stderr) };
}

function refuse(script: string, result: { code: number; stderr: string; stdout: string }): never {
	const tail = (result.stderr || result.stdout).trim().split("\n").slice(-6).join("\n");
	throw new Error(`bun run ${script} exited ${result.code}:\n${tail}`);
}

/** The scan script into a temp file; the reduced data and the file's path (the caller removes the dir). */
async function scanTo(context: Context, dir: string): Promise<{ path: string; data: Scan }> {
	const path = `${dir}/scan.json`;
	const result = await runScript(context, "reports:scan", ["--json", path]);
	if (result.code !== 0) refuse("reports:scan", result);
	const raw = JSON.parse(await Deno.readTextFile(path)) as {
		source: string;
		generatedAt: number;
		bugs: Record<string, unknown>[];
		features: Record<string, unknown>[];
	};
	const refs = (rows: Record<string, unknown>[]) => rows.map((r) => ReportRefSchema.parse(r));
	const data = ScanSchema.parse({
		source: raw.source,
		generatedAt: raw.generatedAt,
		bugCount: raw.bugs.length,
		featureCount: raw.features.length,
		bugs: refs(raw.bugs),
		features: refs(raw.features),
	});
	return { path, data };
}

async function scan(context: Context): Promise<{ name: string }[]> {
	const dir = await Deno.makeTempDir({ prefix: "report-triage-" });
	try {
		const { data } = await scanTo(context, dir);
		context.logger.info(
			"{bugCount} open bug report(s), {featureCount} approved feature request(s) from {source}",
			data,
		);
		return [await context.writeResource("scan", "scan", data)];
	} finally {
		await Deno.remove(dir, { recursive: true }).catch(() => {});
	}
}

/** Scan, then triage; each bug record written since the start becomes a resource, with its files and the digest. */
async function triage(context: Context): Promise<{ name: string }[]> {
	const { maxReports, model, ledger, openPullRequests, sendEmail } = context.globalArgs;
	const dir = await Deno.makeTempDir({ prefix: "report-triage-" });
	const started = Date.now();
	try {
		const { path, data } = await scanTo(context, dir);
		const handles = [await context.writeResource("scan", "scan", data)];
		if (data.bugCount === 0 && data.featureCount === 0) {
			context.logger.info("Nothing to triage");
			return handles;
		}
		const result = await runScript(context, "reports:triage", [
			"--scan",
			path,
			"--max",
			String(maxReports),
			"--out",
			ledger,
			"--model",
			model,
			...(openPullRequests ? [] : ["--no-pr"]),
			...(sendEmail ? [] : ["--no-email"]),
		]);
		if (result.code === 2) refuse("reports:triage", result);
		const ledgerDir = `${context.repoDir}/${ledger}`;
		for await (const entry of Deno.readDir(ledgerDir)) {
			if (!entry.isFile || !entry.name.endsWith(".json") || entry.name.startsWith("feature-"))
				continue;
			const file = `${ledgerDir}/${entry.name}`;
			const stat = await Deno.stat(file);
			if ((stat.mtime?.getTime() ?? 0) < started) continue;
			const raw = JSON.parse(await Deno.readTextFile(file));
			if (raw.dryRun === true) continue;
			const record = TriageSchema.parse(raw);
			context.logger.info("{id}: {outcome} ({priority}, {confidence}){pr}", {
				...record,
				pr: record.pr
					? ` ${record.pr}`
					: record.notOpenedBecause
						? `: ${record.notOpenedBecause}`
						: "",
			});
			handles.push(await context.writeResource("triage", `triage-${record.id}`, record));
			// Each a name of its own: Swamp refuses a run whose resource and files share one
			// ("Duplicate data instance name").
			for (const [spec, ext, prefix] of [
				["triageReport", "md", "record"],
				["triagePatch", "patch", "patch"],
			] as const) {
				try {
					handles.push(
						await context
							.createFileWriter(spec, `${prefix}-${record.id}`)
							.writeText(await Deno.readTextFile(file.replace(/\.json$/, `.${ext}`))),
					);
				} catch {
					if (spec === "triageReport") context.logger.warning("No report file for {id}", record);
				}
			}
		}
		const today = new Date().toISOString().slice(0, 10);
		try {
			handles.push(
				await context
					.createFileWriter("digest", `digest-${today}`)
					.writeText(await Deno.readTextFile(`${ledgerDir}/digests/${today}.md`)),
			);
		} catch {
			context.logger.warning("No digest file for {today}", { today });
		}
		if (result.code === 3)
			throw new Error(
				"claude is not signed in on this machine; nothing more was diagnosed (the digest says so)",
			);
		if (result.code !== 0) context.logger.warning("reports:triage exited {code}", result);
		return handles;
	} finally {
		await Deno.remove(dir, { recursive: true }).catch(() => {});
	}
}

export const behavior = {
	type: "@kevin/report-triage",
	version: "2026.11.29.1",
	description:
		"Report triage: production's open bug reports and approved feature requests as data, a read-only headless Claude Code diagnosing the newest bugs with a draft pull request against dev when the script's rules allow, the approved requests added to the backlog by pull request, and one emailed digest",
	globalArguments: GlobalArgsSchema,
	resources: {
		scan: {
			description:
				"The open bug reports and approved feature requests, newest first: ids, dates and scores, never their words",
			schema: ScanSchema,
			lifetime: "infinite",
			garbageCollection: 60,
		},
		triage: {
			description:
				"One bug report's verdict and outcome: a draft pull request, a fix proposed but not opened and why, a question for the owner, or no action",
			schema: TriageSchema,
			lifetime: "infinite",
			garbageCollection: 200,
		},
	},
	files: {
		triageReport: {
			description:
				"The record as Markdown, as scripts/report-triage.ts wrote it (quotes the report: private)",
			contentType: "text/markdown",
			lifetime: "infinite",
			garbageCollection: 200,
		},
		triagePatch: {
			description: "The diff the agent proposed",
			contentType: "text/x-diff",
			lifetime: "infinite",
			garbageCollection: 200,
		},
		digest: {
			description: "The day's digest, as emailed to the owner (private)",
			contentType: "text/markdown",
			lifetime: "infinite",
			garbageCollection: 60,
		},
	},
	methods: {
		scan: {
			description:
				"List the open bug reports and approved feature requests of `base` (reads the token-gated endpoint only)",
			arguments: z.object({}),
			execute: async (_args: Record<string, never>, context: Context) => ({
				dataHandles: await scan(context),
			}),
		},
		triage: {
			description:
				"Scan, then diagnose up to `maxReports` bug reports without a record, open draft pull requests the rules allow, add approved requests to the backlog and email the digest",
			arguments: z.object({}),
			execute: async (_args: Record<string, never>, context: Context) => ({
				dataHandles: await triage(context),
			}),
		},
	},
};
