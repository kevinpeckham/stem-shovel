/**
 * Swamp behavior type for the browser tests (docs/testing.md "Browser
 * tests"): `run` runs the Playwright suite in tests/e2e against a dev
 * server and records the outcome as typed, versioned data (counts, every
 * failed and flaky test with its first error, the duration, and the commit
 * and working-tree state the server was serving), so a workflow can assert
 * on it and `swamp data query` can compare nights. One definition,
 * `browser-dev`, lives under models/; the browser-tests workflow calls it.
 *
 * The suite only works against a dev build (the `window.__*` hooks exist
 * when `import.meta.env.DEV` is true) signed in as the Screenshot Bot
 * through PREVIEW_AUTH_TOKEN, which only the dev 1Password environment
 * holds, so the suite runs through `varlock run` here and this file carries
 * no secret. Before running, `run` checks that the base answers and serves
 * a dev build: an unreachable or non-dev server is recorded as such
 * (`reachable`, `devBuild`) rather than as 66 failed tests.
 *
 * Retries: a test that fails and then passes on a retry is counted as
 * flaky, listed by title, and does not fail the run; `retries: 0` makes
 * every failure count.
 */
import { z } from "npm:zod@4";

/** playwright.config.ts's own default base, used when the definition names none. */
const CONFIG_DEFAULT_BASE = "https://stem-shovel.bench.lj.dev";
/** Where this run's traces of failures land (gitignored with the rest of .screenshots/). */
const OUTPUT_DIR = ".screenshots/e2e-swamp";

const GlobalArgsSchema = z.object({
	label: z.string().default("dev").describe("A name for the server under test"),
	base: z
		.string()
		.url()
		.optional()
		.describe("The dev server's origin (E2E_BASE); playwright.config.ts's default when unset"),
	retries: z
		.number()
		.int()
		.min(0)
		.max(3)
		.default(1)
		.describe("Playwright retries per test; a pass on a retry is recorded as flaky"),
});
type GlobalArgs = z.infer<typeof GlobalArgsSchema>;

const TestRefSchema = z.object({
	title: z.string().describe("The spec file and the test's title path"),
	file: z.string(),
	line: z.number().int(),
	error: z
		.string()
		.describe("The first error's message, trimmed, or a skip's reason; empty when there is none"),
});

const RunSchema = z.object({
	label: z.string(),
	base: z.string(),
	checkedAt: z.string(),
	commit: z.string().describe("HEAD of the checkout the dev server serves"),
	dirty: z.boolean().describe("Whether that checkout had uncommitted changes when the run started"),
	reachable: z.boolean().describe("Whether the base answered before the run"),
	devBuild: z.boolean().describe("Whether the base serves a dev build (the /@vite/client script)"),
	filter: z.string().describe("The Playwright filter the run was given; empty for the whole suite"),
	retries: z.number().int(),
	total: z.number().int(),
	passed: z.number().int(),
	failed: z.number().int().describe("Tests that failed every attempt"),
	flaky: z.number().int().describe("Tests that failed, then passed on a retry"),
	skipped: z.number().int().describe("Tests that skipped (no token, or the bot's data missing)"),
	durationSec: z.number(),
	ok: z
		.boolean()
		.describe("Reachable dev build, at least one pass, no failure and nothing skipped"),
	summary: z.string(),
	failures: z.array(TestRefSchema),
	flakyTests: z.array(TestRefSchema),
	skippedTests: z.array(TestRefSchema),
});
type Run = z.infer<typeof RunSchema>;

type Context = {
	signal: AbortSignal;
	repoDir: string;
	globalArgs: GlobalArgs;
	logger: {
		info(msg: string, ...args: unknown[]): void;
		warning(msg: string, ...args: unknown[]): void;
	};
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

const decoder = new TextDecoder();

async function git(context: Context, args: string[]): Promise<string> {
	const out = await new Deno.Command("git", {
		args,
		cwd: context.repoDir,
		stdout: "piped",
		stderr: "piped",
		signal: context.signal,
	}).output();
	return out.code === 0 ? decoder.decode(out.stdout).trim() : "";
}

/**
 * Whether the base answers and serves a dev build (Vite's own `/@vite/client`
 * module answers only on a dev server; the page's HTML does not name it
 * under SvelteKit); never throws.
 */
async function probe(base: string): Promise<{ reachable: boolean; devBuild: boolean }> {
	const get = async (path: string) => {
		const res = await fetch(new URL(path, base), { signal: AbortSignal.timeout(20_000) });
		await res.body?.cancel();
		return res;
	};
	try {
		const home = await get("/");
		if (home.status >= 500) return { reachable: false, devBuild: false };
		const vite = await get("/@vite/client");
		const type = vite.headers.get("content-type") ?? "";
		return { reachable: true, devBuild: vite.ok && type.includes("javascript") };
	} catch {
		return { reachable: false, devBuild: false };
	}
}

// deno-lint-ignore no-control-regex
const ANSI = /\x1b\[[0-9;]*m/g;

/** The parts of Playwright's JSON report this reads. */
type JsonSuite = {
	title: string;
	file?: string;
	specs?: {
		title: string;
		file: string;
		line: number;
		tests: {
			status: "expected" | "unexpected" | "flaky" | "skipped";
			results: {
				status?: string;
				error?: { message?: string };
				annotations?: { type: string; description?: string }[];
			}[];
			annotations?: { type: string; description?: string }[];
		}[];
	}[];
	suites?: JsonSuite[];
};
type JsonReport = {
	suites: JsonSuite[];
	stats: { duration: number };
	errors?: { message?: string }[];
};

/**
 * Every test by outcome. Playwright calls a test that failed and then
 * skipped on its retry (a `test.skip` on the bot's data) flaky; here it
 * counts as skipped, since it never passed.
 */
function collect(report: JsonReport) {
	let passed = 0;
	const failures: Run["failures"] = [];
	const flakyTests: Run["flakyTests"] = [];
	const skippedTests: Run["skippedTests"] = [];
	// The top-level suites are the spec files; the ones below them are describe blocks.
	const walk = (suite: JsonSuite, path: string[], top: boolean) => {
		const here = !top && suite.title ? [...path, suite.title] : path;
		for (const spec of suite.specs ?? []) {
			for (const t of spec.tests) {
				const skipReason = [
					...(t.annotations ?? []),
					...t.results.flatMap((r) => r.annotations ?? []),
				].find((a) => a.type === "skip" && a.description)?.description;
				const firstError =
					t.results.find((r) => r.error?.message)?.error?.message?.replace(ANSI, "") ??
					(skipReason ? `skipped: ${skipReason}` : "");
				const ref = {
					title: [spec.file, ...here, spec.title].join(" › "),
					file: spec.file,
					line: spec.line,
					error: firstError.trim().split("\n").slice(0, 6).join("\n").slice(0, 800),
				};
				const last = t.results.at(-1)?.status;
				if (t.status === "unexpected") failures.push(ref);
				else if (t.status === "flaky" && last === "skipped") skippedTests.push(ref);
				else if (t.status === "flaky") flakyTests.push(ref);
				else if (t.status === "skipped") skippedTests.push(ref);
				else passed++;
			}
		}
		for (const s of suite.suites ?? []) walk(s, here, false);
	};
	for (const s of report.suites) walk(s, [], true);
	return { passed, failures, flakyTests, skippedTests };
}

async function run(filter: string, context: Context): Promise<{ name: string }[]> {
	const { label, retries } = context.globalArgs;
	const base = context.globalArgs.base ?? CONFIG_DEFAULT_BASE;
	const startedAt = Date.now();
	const commit = await git(context, ["rev-parse", "--short", "HEAD"]);
	const dirty = (await git(context, ["status", "--porcelain"])) !== "";
	const { reachable, devBuild } = await probe(base);
	const common: Omit<
		Run,
		| "total"
		| "passed"
		| "failed"
		| "flaky"
		| "skipped"
		| "durationSec"
		| "ok"
		| "summary"
		| "failures"
		| "flakyTests"
		| "skippedTests"
	> = {
		label,
		base,
		checkedAt: new Date().toISOString(),
		commit,
		dirty,
		reachable,
		devBuild,
		filter,
		retries,
	};

	if (!reachable || !devBuild) {
		const summary = !reachable
			? `The dev server at ${base} did not answer; no test ran`
			: `${base} does not serve a dev build (no /@vite/client); no test ran`;
		context.logger.warning(summary);
		const data: Run = {
			...common,
			total: 0,
			passed: 0,
			failed: 0,
			flaky: 0,
			skipped: 0,
			durationSec: Math.round((Date.now() - startedAt) / 1000),
			ok: false,
			summary,
			failures: [],
			flakyTests: [],
			skippedTests: [],
		};
		return [await context.writeResource("run", "run", data)];
	}

	const dir = await Deno.makeTempDir({ prefix: "browser-tests-" });
	try {
		const jsonPath = `${dir}/report.json`;
		const args = [
			"varlock",
			"run",
			"--",
			"bun",
			"run",
			"test:e2e",
			"--reporter=list,json",
			`--retries=${retries}`,
			// Its own artifacts folder: Playwright empties its output folder when a run starts, so
			// sharing .screenshots/e2e with a run by hand deletes the other's traces mid-run.
			`--output=${OUTPUT_DIR}`,
			...(filter ? [filter] : []),
		];
		context.logger.info("Running the browser tests against {base}{filter}", {
			base,
			filter: filter ? ` (filter ${filter})` : "",
		});
		const out = await new Deno.Command("bunx", {
			args,
			cwd: context.repoDir,
			env: {
				...(context.globalArgs.base ? { E2E_BASE: context.globalArgs.base } : {}),
				PLAYWRIGHT_JSON_OUTPUT_FILE: jsonPath,
			},
			stdout: "piped",
			stderr: "piped",
			signal: context.signal,
		}).output();
		const log = (decoder.decode(out.stdout) + decoder.decode(out.stderr)).replace(ANSI, "");
		let report: JsonReport;
		try {
			report = JSON.parse(await Deno.readTextFile(jsonPath)) as JsonReport;
		} catch {
			const tail = log.trim().split("\n").slice(-12).join("\n");
			throw new Error(`The browser tests exited ${out.code} without a report:\n${tail}`);
		}
		const { passed, failures, flakyTests, skippedTests } = collect(report);
		const total = passed + failures.length + flakyTests.length + skippedTests.length;
		const ok = failures.length === 0 && skippedTests.length === 0 && passed + flakyTests.length > 0;
		const minutes = (report.stats.duration / 60_000).toFixed(1);
		const parts = [`${passed} passed`];
		if (failures.length) parts.push(`${failures.length} failed`);
		if (flakyTests.length) parts.push(`${flakyTests.length} flaky`);
		if (skippedTests.length) parts.push(`${skippedTests.length} skipped or not run`);
		const summary = `${parts.join(", ")} of ${total} in ${minutes} min at ${commit}${dirty ? " (uncommitted changes)" : ""}${failures.length ? `; failed: ${failures.map((f) => f.title).join("; ")}` : ""}`;
		const data: Run = {
			...common,
			total,
			passed,
			failed: failures.length,
			flaky: flakyTests.length,
			skipped: skippedTests.length,
			durationSec: Math.round(report.stats.duration / 1000),
			ok,
			summary,
			failures,
			flakyTests,
			skippedTests,
		};
		if (!ok) context.logger.warning("Browser tests: {summary}", { summary });
		const handle = await context.writeResource("run", "run", data);
		const logFile = await context.createFileWriter("log", "log").writeText(log);
		return [handle, logFile];
	} finally {
		await Deno.remove(dir, { recursive: true }).catch(() => {});
	}
}

export const behavior = {
	type: "@kevin/browser-tests",
	version: "2026.12.04.1",
	description:
		"Stem Shovel's Playwright browser tests run against a dev server, the outcome kept as data",
	globalArguments: GlobalArgsSchema,
	resources: {
		run: {
			description:
				"One run of the browser tests: counts, ok, every failed, flaky and skipped test, the commit served",
			schema: RunSchema,
			lifetime: "infinite",
			garbageCollection: 30,
		},
	},
	files: {
		log: {
			description: "The list reporter's output of the run (plain text)",
			contentType: "text/plain",
			lifetime: "infinite",
			garbageCollection: 30,
		},
	},
	methods: {
		run: {
			description:
				"Check the dev server is up and a dev build, run the browser tests (all, or those matching `filter`) and record the result",
			arguments: z.object({
				filter: z
					.string()
					.default("")
					.describe("A Playwright filter (a spec file or a pattern); empty runs the whole suite"),
			}),
			execute: async (args: { filter: string }, context: Context) => ({
				dataHandles: await run(args.filter, context),
			}),
		},
	},
};
