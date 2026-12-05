/**
 * Tells Sentry about a run of the browser tests (docs/testing.md, "Browser
 * tests"): a check-in on the cron monitor `nightly-browser-tests`, so a
 * night that fails and a night that never runs both become an issue, and
 * one event a failed test (src/lib/utils/browserTestsReport.ts decides
 * what). The Swamp workflow `browser-tests` runs it after the suite, on
 * its schedule; by hand:
 *
 *   bun run e2e:report --run .screenshots/e2e-swamp/last-run.json
 *
 * NIGHTLY_DRY=1 sends nothing and prints what would go. SENTRY_DSN is
 * optional (the app's DSN by default, so the issues sit with the app's).
 * Exits 0 whatever the run's verdict: the workflow's own asserts fail the
 * run; this only reports.
 */
import * as Sentry from "@sentry/node";
import { readFileSync } from "node:fs";
import { SENTRY_DSN } from "../src/lib/constants/sentryDsn";
import { type BrowserTestsRun, browserTestsReport } from "../src/lib/utils/browserTestsReport";

const MONITOR = "nightly-browser-tests";
/** The monitor's own schedule; keep it the workflow's cron (workflows/workflow-browser-tests.yaml). */
const monitorConfig = {
	schedule: { type: "crontab" as const, value: "0 6 * * *" },
	// The check-in is sent when the run ends, 11 to 19 minutes after the hour.
	checkinMargin: 45,
	maxRuntime: 45,
	timezone: "Etc/UTC",
	failureIssueThreshold: 2, // two bad nights in a row before the monitor's own issue; a failed test is an event at once
	recoveryThreshold: 1,
};

const at = process.argv.indexOf("--run");
const path = at > 0 ? process.argv[at + 1] : undefined;
if (!path) throw new Error("usage: bun run e2e:report --run <the run's JSON>");
const dry = !!process.env.NIGHTLY_DRY;

function read(file: string): BrowserTestsRun | null {
	try {
		return JSON.parse(readFileSync(file, "utf8")) as BrowserTestsRun;
	} catch {
		return null;
	}
}

const report = browserTestsReport(read(path), Date.now());
console.log(
	`${dry ? "dry run, nothing sent: " : ""}check-in ${report.status} (${report.durationSec} s), ${report.events.length} event(s)`,
);
for (const event of report.events) console.log(`  ${event.level}: ${event.message}`);
if (!dry) {
	Sentry.init({
		dsn: process.env.SENTRY_DSN || SENTRY_DSN,
		environment: "browser-tests",
		tracesSampleRate: 0,
	});
	Sentry.captureCheckIn(
		{ monitorSlug: MONITOR, status: report.status, duration: report.durationSec },
		monitorConfig,
	);
	for (const event of report.events)
		Sentry.captureMessage(event.message, {
			level: event.level,
			fingerprint: event.fingerprint,
			extra: event.extra,
		});
	await Sentry.flush(10_000);
}
