/** One run of the browser tests as the Swamp behavior records it (extensions/behaviors/browser_tests.ts), the fields a report reads. */
export interface BrowserTestsRun {
	ok: boolean;
	reachable: boolean;
	devBuild: boolean;
	summary: string;
	base: string;
	commit: string;
	dirty: boolean;
	checkedAt: string;
	durationSec: number;
	skipped: number;
	failures: { title: string; file: string; line: number; error: string }[];
}

/** One thing to tell Sentry about a night's run. */
export interface BrowserTestsEvent {
	message: string;
	level: "error" | "warning";
	/** The same failure on another night is the same issue. */
	fingerprint: string[];
	extra: Record<string, unknown>;
}

/** Past this many failures the server or its data is the fault: one event says so. */
const MASS_FAILURE = 15;
/** A result older than this was left by an earlier run: tonight's left none. */
const STALE_MS = 60 * 60_000;

/**
 * What a night's run of the browser tests tells Sentry (docs/testing.md,
 * "Browser tests"): the cron monitor's check-in, ok or error with the
 * run's length, and the events: one a failed test, by its title; one for
 * a server that was down or not a dev build; one for skipped tests; one
 * when the run left no result at all. A flaky test (it passed on its
 * retry) is not reported. `bun run e2e:report` sends it.
 */
export function browserTestsReport(
	run: BrowserTestsRun | null,
	now: number,
): { status: "ok" | "error"; durationSec: number; events: BrowserTestsEvent[] } {
	if (!run || now - Date.parse(run.checkedAt) > STALE_MS)
		return {
			status: "error",
			durationSec: 0,
			events: [
				{
					message: "Browser tests: the run left no result",
					level: "error",
					fingerprint: ["browser-tests", "no-result"],
					extra: { lastResult: run?.checkedAt ?? null },
				},
			],
		};
	const about = { base: run.base, commit: run.commit, dirty: run.dirty, summary: run.summary };
	return {
		status: run.ok ? "ok" : "error",
		durationSec: run.durationSec,
		events: run.ok ? [] : eventsOf(run, about),
	};
}

function eventsOf(run: BrowserTestsRun, about: Record<string, unknown>): BrowserTestsEvent[] {
	if (!run.reachable || !run.devBuild)
		return [
			{
				message: `Browser tests: ${run.summary}`,
				level: "error",
				fingerprint: ["browser-tests", "server"],
				extra: about,
			},
		];
	if (run.failures.length > MASS_FAILURE)
		return [
			{
				message: `${run.failures.length} browser tests failing (the dev server or its data?)`,
				level: "error",
				fingerprint: ["browser-tests", "mass-failure"],
				extra: { ...about, sample: run.failures.slice(0, MASS_FAILURE).map((f) => f.title) },
			},
		];
	const failed = run.failures.map((f): BrowserTestsEvent => ({
		message: `Browser test failed: ${f.title}`,
		level: "error",
		fingerprint: ["browser-tests", f.title],
		extra: { ...about, file: f.file, line: f.line, error: f.error },
	}));
	if (failed.length > 0 || run.skipped === 0) return failed;
	return [
		{
			message: `Browser tests: ${run.skipped} skipped or not run`,
			level: "warning",
			fingerprint: ["browser-tests", "skipped"],
			extra: about,
		},
	];
}
