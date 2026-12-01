/**
 * Report triage: the second half of the daily pipeline (docs/security.md
 * "Report triage"). For each new bug report of a scan (scripts/report-scan.ts
 * --json), a headless Claude Code with read-only tools diagnoses it in a
 * fresh detached worktree of origin/dev and answers a schema
 * (src/lib/val/TriageAnswerSchema.ts); this script, never the agent, decides
 * what happens with the answer (src/lib/utils/reportPrDecision.ts). A fix
 * becomes a DRAFT pull request against dev only when it is confident, its
 * patch's paths (read with `git apply --numstat`, never the agent's list)
 * pass the path rule, it applies cleanly and its public text passes the
 * privacy check; the script applies the diff, formats the changed files
 * with the main checkout's oxfmt, commits with hooks off and pushes
 * `bugfix/<id>`. Nothing the agent wrote runs here: no install, no tests, no
 * lint, no build; GitHub's CI is the gate, and vercel.json gives bugfix/*
 * no preview build. Approved feature requests become lines of
 * docs/backlog.md through one pull request (no agent involved). A report
 * still open whose pull request from an earlier run is merged and on main,
 * or that a `Fixes-Report: <id>` trailer of a commit on main names, is
 * closed as complete through the token-gated route (git and gh decide,
 * never the agent; not with --no-pr or --dry, nor for a --db scan). One
 * digest goes to the owner by email.
 *
 *   bun run reports:triage --scan scan.json                 # the newest 5 bug reports with no record, the backlog, the email
 *   bun run reports:triage --scan scan.json --dry           # print the first brief and the digest; call nothing
 *   bun run reports:triage --scan scan.json --no-pr --no-email
 *   bun run reports:triage --scan scan.json --force --report <id>   # again, after answering a needs-input report
 *
 * Flags: --scan <file> (required); --max <n> (5); --report <id> (repeatable;
 * overrides the pick, and leaves the backlog alone); --out <dir>
 * (.report-triage, gitignored); --model <id> (claude-opus-5-5); --dry (no
 * agent, worktree, push or email: the first brief and the digest printed,
 * "dry run" records that do not count); --force (diagnose again although a
 * record exists); --keep (leave the worktree for a look); --no-pr (diagnose
 * and record only: a fix is recorded as proposed with its patch kept, and
 * the backlog lines are printed, not pushed); --no-email.
 *
 * The ledger: <out>/<id>.json (the record), <out>/<id>.md (readable, quotes
 * the report: the ledger is private), <out>/<id>.patch with a patch;
 * <out>/feature-<id>.json per request added to the backlog;
 * <out>/digests/<YYYY-MM-DD>.md, each run's digest appended (a dry run's to
 * <YYYY-MM-DD>.dry.md). A bug that fails before the agent answers gets no
 * record, so the next run tries it again.
 *
 * Env: CLAUDE_BIN (default `claude`); the agent and the formatter get only
 * the allowlisted env of scripts/lib/agentProcess.ts, never the varlock
 * secrets; git and gh (signed in, for pushes and pull requests) keep the
 * full env. RESEND_API_KEY, RESEND_MAIL_DOMAIN and TRIAGE_NOTIFY_EMAIL for
 * the digest; without them it is written, not sent. Exits 0 when every
 * chosen report produced a record (and the backlog and the email went
 * through), 1 when anything failed, 2 on a bad argument, 3 when claude is
 * not signed in (after the backlog and the digest).
 */
import { randomBytes } from "node:crypto";
import {
	appendFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { Resend } from "resend";
import * as v from "valibot";
import { TRIAGE_ANSWER_JSON_SCHEMA } from "../src/lib/constants/triageAnswerJsonSchema";
import { backlogLine } from "../src/lib/utils/backlogLine";
import { closeTriageReport } from "../src/lib/utils/closeTriageReport";
import { mergedPrCommit } from "../src/lib/utils/mergedPrCommit";
import { insertBacklogLines } from "../src/lib/utils/insertBacklogLines";
import { isTriageAnswer } from "../src/lib/utils/isTriageAnswer";
import { numstatPaths } from "../src/lib/utils/numstatPaths";
import { patchAddedLines } from "../src/lib/utils/patchAddedLines";
import { REPORT_FIX_LOG_FORMAT, reportFixCommits } from "../src/lib/utils/reportFixCommits";
import { reportPatchRefusal } from "../src/lib/utils/reportPatchRefusal";
import { reportPrDecision } from "../src/lib/utils/reportPrDecision";
import { reportPrivacyRefusal } from "../src/lib/utils/reportPrivacyRefusal";
import { reportTriageArgs } from "../src/lib/utils/reportTriageArgs";
import { reportTriageBrief } from "../src/lib/utils/reportTriageBrief";
import {
	type ReportTriageDigestInput,
	type ReportTriageRecord,
	reportTriageDigest,
} from "../src/lib/utils/reportTriageDigest";
import type { TriageAnswer } from "../src/lib/val/TriageAnswerSchema";
import {
	type TriageReport,
	type TriageScanFile,
	TriageScanFileSchema,
} from "../src/lib/val/TriageScanSchema";
import {
	callClaude,
	changedPaths,
	childEnv,
	discard,
	mainCheckoutStatus,
	must,
	NotSignedIn,
	repoRoot,
	run,
} from "./lib/agentProcess";
import { smoketestHeaders } from "./lib/smoketestHeaders.mjs";

const BASE_BRANCH = "dev";
/** What production is built from: a fix on it is released. */
const PRODUCTION_BRANCH = "main";
/** A pull request's address as `gh pr create` prints it, before it is handed back to gh. */
const PR_URL = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/;
const FIX_LABEL = "report-autofix";
const BACKLOG_LABEL = "report-backlog";
const BACKLOG_FILE = "docs/backlog.md";
const TRAILER = "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>";
/** No hook of this repo or of git's config runs on the triage's commits and pushes. */
const NO_HOOKS = ["-c", "core.hooksPath=/dev/null"];
/**
 * The agent's only tools, in the CLI's restricted mode (callClaude's `onlyTools`: confined to
 * the worktree, no settings files), passed as both --tools and --allowedTools, with no MCP
 * server. No shell at all: `git diff --output=<file>` writes a file, and a user setting such as
 * `Bash(gh pr merge *)` would otherwise be allowed too. The script supplies git's history.
 */
const READ_ONLY_TOOLS = "Read,Glob,Grep";

/** dev's latest commit subjects, for the brief (the agent has no git). */
function recentCommits(cwd: string, ref = "HEAD"): string {
	return run("git", ["log", "--format=%h %as %s", "-40", ref, "--"], { cwd }).stdout;
}

// ---- arguments ------------------------------------------------------------------------

function bad(message: string): never {
	console.error(message);
	process.exit(2);
}
const parsedArgs = reportTriageArgs(process.argv.slice(2));
if ("error" in parsedArgs) bad(parsedArgs.error);
const args = parsedArgs;

let scan: TriageScanFile;
try {
	const checked = v.safeParse(TriageScanFileSchema, JSON.parse(readFileSync(args.scan, "utf8")));
	if (!checked.success)
		bad(
			`${args.scan} is not a reports:scan --json file: ${checked.issues
				.slice(0, 3)
				.map((i) => `${v.getDotPath(i) ?? "(root)"}: ${i.message}`)
				.join("; ")}`,
		);
	scan = checked.output;
} catch (e) {
	bad(`Cannot read the scan file ${args.scan}: ${e instanceof Error ? e.message : String(e)}`);
}

const out = resolve(args.out);
mkdirSync(out, { recursive: true });
const recordPath = (id: string, ext = "json") => join(out, `${id}.${ext}`);
const featurePath = (id: string) => join(out, `feature-${id}.json`);
/** A record from a real run; a --dry record does not hold a report back. */
function hasRecord(path: string) {
	try {
		const r = JSON.parse(readFileSync(path, "utf8"));
		return r.dryRun !== true && r.diagnosis !== "dry run";
	} catch {
		return existsSync(path);
	}
}

let chosen: TriageReport[];
if (args.reports.length) {
	const missing = args.reports.filter((id) => !scan.bugs.some((r) => r.id === id));
	if (missing.length) bad(`Not open bug reports in ${args.scan}: ${missing.join(", ")}`);
	chosen = [];
	for (const id of args.reports) {
		if (!args.force && hasRecord(recordPath(id)))
			console.log(`${id}  skipped: ${recordPath(id)} exists (--force to redo)`);
		else chosen.push(scan.bugs.find((r) => r.id === id) as TriageReport);
	}
} else {
	chosen = scan.bugs.filter((r) => args.force || !hasRecord(recordPath(r.id))).slice(0, args.max);
}
const pendingFeatures = args.reports.length
	? []
	: scan.features.filter((r) => !hasRecord(featurePath(r.id)));

// ---- helpers ----------------------------------------------------------------------------

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const firstLine = (s: string) => oneLine(s.trim().split("\n")[0] ?? "").slice(0, 300);
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const today = new Date().toISOString().slice(0, 10);

/** The static segments of the app's routes (`projects`, `sessions`…); every other page-path segment is the reporter's. */
function staticSegments(dir = join(repoRoot, "src", "routes")): Set<string> {
	const set = new Set<string>();
	const walk = (d: string) => {
		for (const name of readdirSync(d)) {
			const full = join(d, name);
			if (!statSync(full).isDirectory()) continue;
			if (!/^[[(]/.test(name)) set.add(name.toLowerCase());
			walk(full);
		}
	};
	walk(dir);
	return set;
}
const STATIC_SEGMENTS = staticSegments();

/** Email addresses the files a patch touches hold already (in the worktree, before the patch). */
function emailsIn(wt: string, paths: string[]) {
	const found: string[] = [];
	for (const p of paths) {
		const full = join(wt, p);
		if (!existsSync(full) || !statSync(full).isFile()) continue;
		found.push(
			...(readFileSync(full, "utf8").match(
				/[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi,
			) ?? []),
		);
	}
	return found;
}

/** Removes a worktree an earlier run (or --keep) left at `wt`. */
function clearWorktree(wt: string) {
	if (!existsSync(wt)) return;
	run("git", ["worktree", "remove", "--force", wt]);
	rmSync(wt, { recursive: true, force: true });
	run("git", ["worktree", "prune"]);
}
const remoteHas = (branch: string) =>
	must("git", ["ls-remote", "--heads", "origin", `refs/heads/${branch}`]).trim().length > 0;

/** Makes sure the label exists on GitHub; false (and a warning) when it cannot be made. */
function ensureLabel(name: string, description: string, color: string, cwd: string) {
	const labels = run(
		"gh",
		["label", "list", "--limit", "200", "--json", "name", "--jq", ".[].name"],
		{
			cwd,
		},
	);
	if (labels.ok && labels.stdout.split("\n").includes(name)) return true;
	const made = run(
		"gh",
		["label", "create", name, "--description", description, "--color", color],
		{
			cwd,
		},
	);
	if (!made.ok) console.warn(`  could not create the label ${name}: ${firstLine(made.stderr)}`);
	return made.ok;
}
/** The pull request's URL from `gh pr create`'s output. */
function prUrlOf(created: string) {
	const url = created
		.trim()
		.split("\n")
		.reverse()
		.find((l) => /^https:\/\/github\.com\/\S+\/pull\/\d+$/.test(l.trim()));
	if (!url) throw new Error(`gh pr create printed no pull request URL:\n${created.slice(0, 500)}`);
	return url.trim();
}

// ---- one bug report ---------------------------------------------------------------------

/** The pull request's title and body and the commit message: the agent's public words and the script's own. */
function prTexts(report: TriageReport, answer: TriageAnswer, summary: string, paths: string[]) {
	const title = `fix: ${summary}`;
	const body = [
		answer.publicSummary.trim(),
		"",
		"## Risk",
		"",
		answer.risk.trim() || "(none given)",
		"",
		"## Files",
		"",
		...paths.map((p) => `- \`${p}\``),
		"",
		`Opened as a draft by the daily report triage (scripts/report-triage.ts) from report \`${report.id}\`. Nothing was run on the machine that opened it (no install, tests, lint or build), so CI is the gate; review before marking it ready.`,
	].join("\n");
	const commit = `${title}\n\n${answer.publicSummary.trim()}\n\nOpened by the report triage from report ${report.id}.`;
	return { title, body, commit };
}

/** Formats the changed files with the main checkout's oxfmt, run in the worktree with the minimal env; a note when it did not. */
function formatChanged(wt: string, paths: string[]): string | null {
	const bin = join(repoRoot, "node_modules", ".bin", "oxfmt");
	if (!existsSync(bin)) return "not formatted: the main checkout has no node_modules/.bin/oxfmt";
	const files = paths.filter(
		(p) => /\.(ts|js|mjs|cjs|json|css)$/.test(p) && p !== "src/env.d.ts" && existsSync(join(wt, p)),
	);
	const svelte = paths.filter((p) => p.endsWith(".svelte"));
	const notes: string[] = [];
	if (svelte.length)
		notes.push(
			`not formatted (.svelte needs the Svelte plugin, and the triage worktree has no install): ${svelte.join(", ")}`,
		);
	if (files.length) {
		// The settings of vite.config.ts's `fmt`, as a JSON file: no config code is loaded or run.
		const config = join(out, "oxfmt.json");
		writeFileSync(config, `${JSON.stringify({ useTabs: true, printWidth: 100 })}\n`);
		const r = run(bin, ["-c", config, "--disable-nested-config", ...files], {
			cwd: wt,
			env: childEnv(),
			timeout: 120_000,
		});
		if (!r.ok)
			notes.push(`formatting failed, left unformatted: ${firstLine(r.stderr || r.stdout)}`);
	}
	return notes.length ? notes.join("; ") : null;
}

/** Applies the patch, formats, commits by path with hooks off, pushes the branch and opens the draft. */
function openPr(
	report: TriageReport,
	wt: string,
	branch: string,
	patchFile: string,
	paths: string[],
	texts: ReturnType<typeof prTexts>,
) {
	must("git", ["apply", patchFile], { cwd: wt });
	const formatNote = formatChanged(wt, paths);
	const extra = changedPaths(wt).filter((p) => !paths.includes(p));
	if (extra.length)
		throw new Error(`files outside the patch changed after applying it: ${extra.join(", ")}`);
	const msgFile = join(out, `${report.id}.commit.txt`);
	const bodyFile = join(out, `${report.id}.pr.md`);
	try {
		writeFileSync(msgFile, `${texts.commit}\n\n${TRAILER}\n`);
		writeFileSync(
			bodyFile,
			formatNote ? `${texts.body}\n\nFormatting: ${formatNote}.\n` : `${texts.body}\n`,
		);
		must("git", ["add", "--all", "--", ...paths], { cwd: wt });
		must("git", [...NO_HOOKS, "commit", "--quiet", "--no-verify", "-F", msgFile], { cwd: wt });
		must(
			"git",
			[...NO_HOOKS, "push", "--quiet", "--no-verify", "origin", `HEAD:refs/heads/${branch}`],
			{ cwd: wt },
		);
		const label = ensureLabel(
			FIX_LABEL,
			"A draft fix the daily report triage opened; CI is its gate",
			"d93f0b",
			wt,
		)
			? ["--label", FIX_LABEL]
			: [];
		const created = must(
			"gh",
			[
				"pr",
				"create",
				"--draft",
				"--base",
				BASE_BRANCH,
				"--head",
				branch,
				"--title",
				texts.title,
				"--body-file",
				bodyFile,
				...label,
			],
			{ cwd: wt },
		);
		return { url: prUrlOf(created), formatNote };
	} finally {
		rmSync(msgFile, { force: true });
		rmSync(bodyFile, { force: true });
	}
}

function writeRecord(record: ReportTriageRecord) {
	writeFileSync(recordPath(record.id), `${JSON.stringify(record, null, "\t")}\n`);
	const r = record;
	const md = [
		`# ${r.id}: ${oneLine(r.report.title)}`,
		"",
		`Filed ${new Date(r.report.createdAt).toISOString().slice(0, 10)} on ${r.report.pageUrl || "(no page)"}; browser ${r.report.userAgent || "(not captured)"}.`,
		`Diagnosed ${r.diagnosedAt} by ${r.model}: verdict ${r.verdict}, priority ${r.priority}, confidence ${r.confidence}; outcome ${r.outcome}.`,
		...(r.notOpenedBecause ? ["", `Not opened because ${r.notOpenedBecause}.`] : []),
		"",
		"## The report (private)",
		"",
		...r.report.body.split("\n").map((l) => `> ${l}`),
		"",
		"## Summary",
		"",
		r.summary || "(none)",
		"",
		"## Diagnosis",
		"",
		r.diagnosis,
		"",
		"## Recommendation",
		"",
		r.recommendation,
		...(r.question ? ["", "## Question for the owner", "", r.question] : []),
		"",
		"## Risk",
		"",
		r.risk || "(none given)",
		"",
		"## Public summary",
		"",
		r.publicSummary || "(none)",
		"",
		"## Pull request",
		"",
		r.pr ? `${r.pr} (branch ${r.branch})` : "No PR.",
		...(r.files.length
			? ["", "## Files the agent named", "", ...r.files.map((f) => `- ${f}`)]
			: []),
		...(r.patchFiles?.length
			? ["", "## Files the patch touches", "", ...r.patchFiles.map((f) => `- ${f}`)]
			: []),
		...(r.patch ? ["", `Patch: ${r.patch}`] : []),
		...(r.warnings.length ? ["", "## Warnings", "", ...r.warnings.map((w) => `- ${w}`)] : []),
		"",
	].join("\n");
	writeFileSync(recordPath(record.id, "md"), md);
}

function reportOf(report: TriageReport): ReportTriageRecord["report"] {
	return {
		title: report.title,
		body: report.body,
		pageUrl: report.pageUrl,
		userAgent: report.userAgent,
		createdAt: report.createdAt,
	};
}

function dryRun(report: TriageReport, first: boolean) {
	if (first)
		console.log(
			`${reportTriageBrief(report, { nonce: randomBytes(12).toString("hex"), recentCommits: recentCommits(repoRoot, `origin/${BASE_BRANCH}`) })}\n\n---\nTools (--restricted, --tools and --allowedTools, --strict-mcp-config): ${READ_ONLY_TOOLS}\n`,
		);
	writeRecord({
		id: report.id,
		report: reportOf(report),
		diagnosedAt: new Date().toISOString(),
		model: args.model,
		priority: "low",
		verdict: "no-action",
		confidence: "low",
		summary: "",
		diagnosis: "dry run",
		risk: "",
		recommendation: "dry run: no agent was called",
		question: "",
		files: [],
		publicSummary: "",
		outcome: "no-action",
		warnings: [],
		costUsd: 0,
		durationMs: 0,
		dryRun: true,
	});
}

function triage(report: TriageReport): { record: ReportTriageRecord; failed?: string } {
	const wt = join(out, `wt-${report.id}`);
	const branch = `bugfix/${report.id.toLowerCase()}`;
	clearWorktree(wt);
	must("git", ["worktree", "add", "--detach", wt, `origin/${BASE_BRANCH}`]);
	try {
		const base = must("git", ["rev-parse", "HEAD"], { cwd: wt }).trim();
		const mainBefore = mainCheckoutStatus();
		const nonce = randomBytes(12).toString("hex");
		const { answer, costUsd, durationMs } = callClaude({
			prompt: reportTriageBrief(report, { nonce, recentCommits: recentCommits(wt) }),
			cwd: wt,
			schema: TRIAGE_ANSWER_JSON_SCHEMA,
			model: args.model,
			allowedTools: READ_ONLY_TOOLS,
			onlyTools: READ_ONLY_TOOLS,
			isAnswer: isTriageAnswer,
		});
		const summary = oneLine(answer.summary).slice(0, 70) || `the defect in report ${report.id}`;

		// The agent had read-only tools; whatever it changed anyway is discarded and holds the PR back.
		const warnings: string[] = [];
		if (mainCheckoutStatus() !== mainBefore)
			warnings.push(
				"the main checkout's git status changed while the agent ran; check it by hand (nothing there was reverted)",
			);
		const touched = changedPaths(wt);
		if (touched.length) {
			warnings.push(
				`the read-only agent changed ${touched.join(", ")} in the worktree; discarded, not taken as the patch`,
			);
			discard(wt);
		}
		const head = run("git", ["rev-parse", "HEAD"], { cwd: wt }).stdout.trim();
		if (head !== base) warnings.push(`the agent moved the worktree's HEAD to ${head.slice(0, 12)}`);
		const tamper = warnings.length ? warnings.join("; ") : null;

		const record: ReportTriageRecord = {
			id: report.id,
			report: reportOf(report),
			diagnosedAt: new Date().toISOString(),
			model: args.model,
			priority: answer.priority,
			verdict: answer.verdict,
			confidence: answer.confidence,
			summary,
			diagnosis: answer.diagnosis,
			risk: answer.risk,
			recommendation: answer.recommendation,
			question: answer.question,
			files: answer.files,
			publicSummary: answer.publicSummary,
			outcome: answer.verdict === "fix" ? "proposed" : answer.verdict,
			warnings,
			costUsd,
			durationMs,
		};

		const patch = answer.patch?.trim()
			? answer.patch.endsWith("\n")
				? answer.patch
				: `${answer.patch}\n`
			: undefined;
		let paths: string[] = [];
		let pathRefusal: string | null = null;
		let applyRefusal: string | null = null;
		let privacyRefusal: string | null = null;
		let branchRefusal: string | null = null;
		const patchFile = recordPath(report.id, "patch");
		if (patch) {
			writeFileSync(patchFile, patch);
			record.patch = patchFile;
			const numstat = run("git", ["apply", "--numstat", "-z", patchFile], { cwd: wt });
			if (!numstat.ok) pathRefusal = `the patch does not parse: ${firstLine(numstat.stderr)}`;
			else {
				paths = numstatPaths(numstat.stdout);
				record.patchFiles = paths;
				pathRefusal = reportPatchRefusal(paths, patch);
			}
			if (!pathRefusal) {
				const check = run("git", ["apply", "--check", patchFile], { cwd: wt });
				if (!check.ok) applyRefusal = `git apply --check failed: ${firstLine(check.stderr)}`;
			}
			const texts = prTexts(report, answer, summary, paths);
			privacyRefusal = reportPrivacyRefusal({
				report,
				texts: [texts.title, texts.body, texts.commit],
				addedLines: patchAddedLines(patch),
				knownEmails: emailsIn(wt, paths),
				staticSegments: STATIC_SEGMENTS,
			});
			if (!args.noPr && answer.verdict === "fix" && remoteHas(branch))
				branchRefusal = `origin already has ${branch}; review or delete its pull request first`;
		}

		const decision = reportPrDecision({
			answer,
			noPr: args.noPr,
			patch,
			tamper,
			branchRefusal,
			pathRefusal,
			applyRefusal,
			privacyRefusal,
		});
		let failed: string | undefined;
		if (decision.open) {
			try {
				const { url, formatNote } = openPr(
					report,
					wt,
					branch,
					patchFile,
					paths,
					prTexts(report, answer, summary, paths),
				);
				record.outcome = "pr";
				record.pr = url;
				record.branch = branch;
				if (formatNote) warnings.push(formatNote);
			} catch (e) {
				failed = `the pull request was not opened: ${message(e)}`;
				record.notOpenedBecause = failed;
				warnings.push(failed);
				if (run("git", ["ls-remote", "--heads", "origin", `refs/heads/${branch}`]).stdout.trim())
					record.branch = branch;
			}
		} else if (answer.verdict === "fix") record.notOpenedBecause = decision.reason;
		writeRecord(record);
		return { record, failed };
	} finally {
		if (!args.keep) clearWorktree(wt);
	}
}

// ---- feature requests -------------------------------------------------------------------

const BACKLOG_INTRO = "# Backlog\n\nWork queued for later, with where each item came from.\n";

/** The approved requests as backlog lines, through the open report-backlog pull request or a new one. */
function backlog(pending: TriageReport[]): ReportTriageDigestInput["backlog"] {
	const entries = pending.map((r) => ({ id: r.id, line: backlogLine(r) }));
	if (!entries.length) return { titles: [] };
	if (args.dry || args.noPr) {
		console.log(
			`\nWould add to ${BACKLOG_FILE} under "## From feature requests" (${args.dry ? "--dry" : "--no-pr"}: not pushed):`,
		);
		for (const e of entries) console.log(e.line);
		return { titles: pending.map((r) => r.title), wouldAdd: true };
	}
	const open = run(
		"gh",
		[
			"pr",
			"list",
			"--label",
			BACKLOG_LABEL,
			"--state",
			"open",
			"--json",
			"number,headRefName,url",
			"--limit",
			"10",
		],
		{},
	);
	if (!open.ok) throw new Error(`gh pr list failed: ${firstLine(open.stderr)}`);
	const existing = (JSON.parse(open.stdout || "[]") as { headRefName: string; url: string }[]).find(
		(p) => /^backlog\/\d{4}-\d{2}-\d{2}(-\d+)?$/.test(p.headRefName),
	);
	let branch: string;
	let start: string;
	if (existing) {
		branch = existing.headRefName;
		must("git", [
			"fetch",
			"--quiet",
			"origin",
			`+refs/heads/${branch}:refs/remotes/origin/${branch}`,
		]);
		start = `origin/${branch}`;
	} else {
		branch = `backlog/${today}`;
		for (let n = 2; remoteHas(branch); n++) branch = `backlog/${today}-${n}`;
		start = `origin/${BASE_BRANCH}`;
	}
	const wt = join(out, "wt-backlog");
	clearWorktree(wt);
	must("git", ["worktree", "add", "--detach", wt, start]);
	try {
		const file = join(wt, BACKLOG_FILE);
		const before = existsSync(file) ? readFileSync(file, "utf8") : BACKLOG_INTRO;
		const { markdown, added } = insertBacklogLines(before, entries);
		const addedReports = pending.filter((r) => added.includes(r.id));
		let pr = existing?.url;
		if (added.length) {
			writeFileSync(file, markdown);
			const msgFile = join(out, "backlog.commit.txt");
			const bodyFile = join(out, "backlog.pr.md");
			try {
				writeFileSync(
					msgFile,
					`docs: ${added.length} approved feature request${added.length === 1 ? "" : "s"} for the backlog\n\nAdded by the report triage (scripts/report-triage.ts) from /feature-requests: ${added.join(", ")}.\n`,
				);
				must("git", ["add", "--", BACKLOG_FILE], { cwd: wt });
				must("git", [...NO_HOOKS, "commit", "--quiet", "--no-verify", "-F", msgFile], { cwd: wt });
				must(
					"git",
					[...NO_HOOKS, "push", "--quiet", "--no-verify", "origin", `HEAD:refs/heads/${branch}`],
					{ cwd: wt },
				);
				if (!existing) {
					writeFileSync(
						bodyFile,
						`Approved feature requests from /feature-requests, added to \`${BACKLOG_FILE}\` under "From feature requests" by the daily report triage (scripts/report-triage.ts). No agent wrote these lines: each is the request's own title and the start of its body (already public on the site), sanitized. Later runs add their requests to this pull request while it is open.\n`,
					);
					const label = ensureLabel(
						BACKLOG_LABEL,
						"Approved feature requests the daily report triage adds to docs/backlog.md",
						"0e8a16",
						wt,
					)
						? ["--label", BACKLOG_LABEL]
						: [];
					pr = prUrlOf(
						must(
							"gh",
							[
								"pr",
								"create",
								"--base",
								BASE_BRANCH,
								"--head",
								branch,
								"--title",
								`docs: approved feature requests for the backlog (${today})`,
								"--body-file",
								bodyFile,
								...label,
							],
							{ cwd: wt },
						),
					);
				}
			} finally {
				rmSync(msgFile, { force: true });
				rmSync(bodyFile, { force: true });
			}
		}
		// A request the file already names is recorded too, so it is not offered again.
		for (const r of pending)
			writeFileSync(
				featurePath(r.id),
				`${JSON.stringify(
					{
						id: r.id,
						title: r.title,
						recordedAt: new Date().toISOString(),
						added: added.includes(r.id),
						branch,
						pr: pr ?? null,
					},
					null,
					"\t",
				)}\n`,
			);
		return { titles: addedReports.map((r) => r.title), pr };
	} finally {
		if (!args.keep) clearWorktree(wt);
	}
}

// ---- the digest -------------------------------------------------------------------------

async function sendDigest(digest: ReturnType<typeof reportTriageDigest>): Promise<string | null> {
	const to = process.env.TRIAGE_NOTIFY_EMAIL;
	const key = process.env.RESEND_API_KEY;
	const domain = process.env.RESEND_MAIL_DOMAIN;
	if (!to || !key || !domain) {
		const unset = [
			!to && "TRIAGE_NOTIFY_EMAIL",
			!key && "RESEND_API_KEY",
			!domain && "RESEND_MAIL_DOMAIN",
		].filter(Boolean);
		console.log(`email skipped: ${unset.join(", ")} not set`);
		return null;
	}
	const { error } = await new Resend(key).emails.send({
		from: `Stem Shovel <no-reply@${domain}>`,
		to,
		subject: digest.subject.replace(/[\r\n<>]/g, " ").slice(0, 200),
		text: digest.text,
		html: digest.html,
	});
	if (error) return `the digest email was not sent: ${error.message}`;
	console.log("digest emailed");
	return null;
}

// ---- closing what an earlier run fixed ---------------------------------------------------

/** The pull request an earlier run opened for a report, when its record names one. */
function prOf(id: string): string | null {
	try {
		const record = JSON.parse(readFileSync(recordPath(id), "utf8")) as Partial<ReportTriageRecord>;
		return typeof record.pr === "string" && PR_URL.test(record.pr) ? record.pr : null;
	} catch {
		return null;
	}
}

/** Whether the pull request is merged and its merge commit is on production's branch (fetched first). */
function released(pr: string): boolean {
	const view = run("gh", ["pr", "view", pr, "--json", "state,mergeCommit"]);
	const sha = view.ok ? mergedPrCommit(view.stdout) : null;
	if (!sha) return false;
	// A commit this clone does not hold is not on the branch just fetched: git fails, and the report stays open.
	return run("git", ["merge-base", "--is-ancestor", sha, `origin/${PRODUCTION_BRANCH}`]).ok;
}

/** The scan's open reports whose record names the pull request an earlier run opened for them. */
const withPullRequest = () =>
	scan.bugs.flatMap((report) => {
		const pr = prOf(report.id);
		return pr ? [{ report, pr }] : [];
	});

/** Sets one report complete on the scanned stage; the refusal, or null when it is closed. */
async function closeOnStage(id: string): Promise<string | null> {
	const result = await closeTriageReport({
		base: scan.source,
		id,
		status: "complete",
		token: process.env.TRIAGE_WRITE_TOKEN,
		headers: smoketestHeaders(`${scan.source}/api/triage/reports`, scan.source),
	});
	return result.ok ? null : result.error;
}

/**
 * The scan's open reports that a `Fixes-Report` trailer on production's branch (fetched first)
 * names, with the newest such commit, leaving out those in `skip`; null when git failed.
 */
function fixedByHand(skip: Set<string>): { report: TriageReport; sha: string }[] | null {
	const log = run("git", [
		"log",
		"--regexp-ignore-case",
		"--grep=fixes-report",
		`--format=${REPORT_FIX_LOG_FORMAT}`,
		`origin/${PRODUCTION_BRANCH}`,
		"--",
	]);
	if (!log.ok) return null;
	const fixes = reportFixCommits(log.stdout);
	return scan.bugs.flatMap((report) => {
		const sha = fixes.get(report.id);
		return sha && !skip.has(report.id) ? [{ report, sha }] : [];
	});
}

/** The repository's address on GitHub, for a commit's link in the digest; null when gh does not say. */
function repoUrl(): string | null {
	const url = run("gh", ["repo", "view", "--json", "url", "--jq", ".url"]).stdout.trim();
	return /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(url) ? url : null;
}
/** Asked of gh once, and only when a commit closes something. */
let repo: string | null | undefined;
/** A commit's address on GitHub for the digest, or its bare hash when gh does not say. */
function commitUrl(sha: string): string {
	if (repo === undefined) repo = repoUrl();
	return repo ? `${repo}/commit/${sha}` : sha;
}

type Closed = NonNullable<ReportTriageDigestInput["closed"]>;

/** Closes one report on the stage and notes it in `closed`, or its refusal in `failed`; `how` names the fix for the console. */
async function closeFixed(
	report: TriageReport,
	fix: string,
	how: string,
	closed: Closed,
	failed: ReportTriageDigestInput["failures"],
) {
	const refused = await closeOnStage(report.id);
	if (refused) failed.push({ what: `closing ${report.id}`, error: refused });
	else {
		closed.push({ id: report.id, title: report.title, fix });
		console.log(`${report.id}  closed as complete: ${how} is on ${PRODUCTION_BRANCH}`);
	}
}

/**
 * Closes, as complete, the open bug reports whose fix is released
 * (docs/security.md "Closing a report"): the report is still open on the
 * scanned stage, and either an earlier run's record names the pull request
 * it opened, GitHub says that pull request is merged and git says its merge
 * commit is on main, or a commit on main carries a `Fixes-Report: <id>`
 * trailer (a fix made by hand). A report is tried once, the pull request
 * first. Nothing the agent wrote decides this: the privacy check refuses a
 * pull request whose text has a Fixes-Report line. Left alone with --dry,
 * with --no-pr (which is how the dev stage runs), for a scan that did not
 * come from a stage's own https origin, and without TRIAGE_WRITE_TOKEN
 * (closing is not set up: nothing is asked of GitHub or sent).
 */
async function closeReleased(failed: ReportTriageDigestInput["failures"]): Promise<Closed> {
	const closed: Closed = [];
	const off =
		args.dry || args.noPr || !scan.source.startsWith("https://") || !process.env.TRIAGE_WRITE_TOKEN;
	// The trailers are known only after the fetch, so any open bug report is reason enough to fetch.
	if (off || !scan.bugs.length) return closed;
	const fetched = run("git", ["fetch", "--quiet", "origin", PRODUCTION_BRANCH]);
	if (!fetched.ok) {
		failed.push({ what: "closing fixed reports", error: firstLine(fetched.stderr) });
		return closed;
	}
	const tried = new Set<string>();
	for (const { report, pr } of withPullRequest().filter((f) => released(f.pr))) {
		tried.add(report.id);
		await closeFixed(report, pr, `pull request ${pr}`, closed, failed);
	}
	await closeFixedByHand(tried, closed, failed);
	return closed;
}

/** The second half of closeReleased, after the fetch: the reports a Fixes-Report trailer on main names, except those `tried`. */
async function closeFixedByHand(
	tried: Set<string>,
	closed: Closed,
	failed: ReportTriageDigestInput["failures"],
) {
	const byHand = fixedByHand(tried);
	if (!byHand) {
		failed.push({ what: "closing fixed reports", error: "git log of main failed" });
		return;
	}
	for (const { report, sha } of byHand) {
		const how = `commit ${sha.slice(0, 12)} (Fixes-Report trailer)`;
		await closeFixed(report, commitUrl(sha), how, closed, failed);
	}
}

// ---- run --------------------------------------------------------------------------------

const records: ReportTriageRecord[] = [];
const failures: ReportTriageDigestInput["failures"] = [];
const closed = await closeReleased(failures);
let signedOut = false;
if (!args.dry && (chosen.length || pendingFeatures.length)) {
	try {
		must("git", ["fetch", "--quiet", "origin", BASE_BRANCH]);
	} catch (e) {
		console.error(message(e));
		process.exit(1);
	}
}
if (!chosen.length)
	console.log("No bug report to diagnose: every chosen one already has a record.");
for (const [n, report] of chosen.entries()) {
	if (args.dry) {
		dryRun(report, n === 0);
		console.log(`${report.id}  dry run  (no agent called)`);
		continue;
	}
	try {
		const { record, failed } = triage(report);
		records.push(record);
		if (failed) failures.push({ what: report.id, error: failed });
		console.log(
			`${report.id}  ${record.outcome}  ${record.priority}/${record.confidence}  ${record.pr ?? record.notOpenedBecause ?? ""}`,
		);
		if (record.warnings.length) console.log(`  warning: ${record.warnings.join("; ")}`);
	} catch (e) {
		if (e instanceof NotSignedIn) {
			signedOut = true;
			failures.push({ what: report.id, error: "claude is not signed in on this machine" });
			console.error("claude is not signed in on this machine; no further report is diagnosed");
			break;
		}
		failures.push({ what: report.id, error: message(e) });
		console.log(`${report.id}  failed`);
		console.error(`  ${message(e)}`.replace(/\n/g, "\n  "));
	}
}

let backlogResult: ReportTriageDigestInput["backlog"] = { titles: [] };
try {
	backlogResult = backlog(pendingFeatures);
	if (backlogResult.titles.length && !backlogResult.wouldAdd)
		console.log(`backlog: ${backlogResult.titles.length} added, ${backlogResult.pr ?? "no PR"}`);
} catch (e) {
	failures.push({ what: "the backlog", error: message(e) });
	console.error(`the backlog: ${message(e)}`);
}

const waiting = scan.bugs.filter((r) => !hasRecord(recordPath(r.id))).length;
const digest = reportTriageDigest({
	date: today,
	records,
	backlog: backlogResult,
	failures,
	closed,
	waiting,
	dryRun: args.dry,
});
const digests = join(out, "digests");
mkdirSync(digests, { recursive: true });
const digestFile = join(digests, `${today}${args.dry ? ".dry" : ""}.md`);
if (args.dry) writeFileSync(digestFile, digest.text);
else
	appendFileSync(
		digestFile,
		`${existsSync(digestFile) ? "\n---\n\n" : ""}<!-- run at ${new Date().toISOString()} -->\n\n${digest.text}`,
	);

const somethingNew =
	records.length > 0 ||
	closed.length > 0 ||
	failures.length > 0 ||
	(backlogResult.titles.length > 0 && !backlogResult.wouldAdd);
if (args.dry) {
	console.log(`\n--- the digest it would send ---\nSubject: ${digest.subject}\n\n${digest.text}`);
	console.log(
		`(dry run: nothing sent; TRIAGE_NOTIFY_EMAIL is ${process.env.TRIAGE_NOTIFY_EMAIL ? "set" : "unset"}; written to ${digestFile})`,
	);
} else if (args.noEmail) console.log(`--no-email: digest written to ${digestFile}, not sent`);
else if (!somethingNew) console.log(`nothing new: no email; digest written to ${digestFile}`);
else {
	try {
		const failed = await sendDigest(digest);
		if (failed) {
			failures.push({ what: "the email", error: failed });
			console.error(failed);
		}
	} catch (e) {
		failures.push({ what: "the email", error: message(e) });
		console.error(`the digest email: ${message(e)}`);
	}
}

process.exit(signedOut ? 3 : failures.length ? 1 : 0);
