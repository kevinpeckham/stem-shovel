import { describe, expect, test } from "vite-plus/test";
import { type BrowserTestsRun, browserTestsReport } from "./browserTestsReport";

const NOW = Date.parse("2026-12-05T06:20:00Z");
const run = (over: Partial<BrowserTestsRun> = {}): BrowserTestsRun => ({
	ok: true,
	reachable: true,
	devBuild: true,
	summary: "66 passed of 66 in 11.1 min at abc1234",
	base: "https://dev.example",
	commit: "abc1234",
	dirty: false,
	checkedAt: "2026-12-05T06:00:10Z",
	durationSec: 668,
	skipped: 0,
	failures: [],
	...over,
});
const failure = (title: string) => ({ title, file: "a.spec.ts", line: 9, error: "boom" });

describe("browserTestsReport", () => {
	test("a clean run is an ok check-in with its duration and nothing else", () => {
		expect(browserTestsReport(run(), NOW)).toEqual({ status: "ok", durationSec: 668, events: [] });
	});

	test("each failed test is its own event, fingerprinted by its title so a night after night failure is one issue", () => {
		const report = browserTestsReport(
			run({ ok: false, failures: [failure("a.spec.ts › one"), failure("b.spec.ts › two")] }),
			NOW,
		);
		expect(report.status).toBe("error");
		expect(report.events.map((e) => e.fingerprint)).toEqual([
			["browser-tests", "a.spec.ts › one"],
			["browser-tests", "b.spec.ts › two"],
		]);
		expect(report.events[0]).toMatchObject({
			level: "error",
			message: "Browser test failed: a.spec.ts › one",
			extra: { file: "a.spec.ts", line: 9, error: "boom", commit: "abc1234", dirty: false },
		});
	});

	test("many failures at once are one event, not a flood: the server or its data, not sixteen bugs", () => {
		const failures = Array.from({ length: 16 }, (_, i) => failure(`s.spec.ts › ${i}`));
		const report = browserTestsReport(run({ ok: false, failures }), NOW);
		expect(report.events).toHaveLength(1);
		expect(report.events[0].fingerprint).toEqual(["browser-tests", "mass-failure"]);
		expect(report.events[0].message).toMatch(/^16 browser tests failing/);
	});

	test("a dev server that is down, or not a dev build, is one event about the server", () => {
		for (const over of [{ reachable: false }, { devBuild: false }]) {
			const report = browserTestsReport(run({ ok: false, summary: "no test ran", ...over }), NOW);
			expect(report.status).toBe("error");
			expect(report.events.map((e) => e.fingerprint)).toEqual([["browser-tests", "server"]]);
		}
	});

	test("skipped tests alone fail the night, as a warning", () => {
		const report = browserTestsReport(run({ ok: false, skipped: 2 }), NOW);
		expect(report.status).toBe("error");
		expect(report.events).toEqual([
			expect.objectContaining({ level: "warning", fingerprint: ["browser-tests", "skipped"] }),
		]);
	});

	test("no result, or one left by an earlier night, says the run itself failed", () => {
		for (const stale of [null, run({ checkedAt: "2026-12-04T06:00:10Z" })]) {
			const report = browserTestsReport(stale, NOW);
			expect(report.status).toBe("error");
			expect(report.events.map((e) => e.fingerprint)).toEqual([["browser-tests", "no-result"]]);
		}
	});
});
