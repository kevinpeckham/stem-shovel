import { describe, expect, test } from "vite-plus/test";
import { type ReportTriageRecord, reportTriageDigest } from "./reportTriageDigest";

const record = (over: Partial<ReportTriageRecord>): ReportTriageRecord => ({
	id: "bugAAAA0001",
	report: {
		title: "Play does nothing",
		body: "I press play.\nNothing.",
		pageUrl: "https://www.stemshovel.com/band/projects/a/b",
		userAgent: "UA",
		createdAt: 1,
	},
	diagnosedAt: "2026-11-29T09:30:00.000Z",
	model: "claude-opus-5-5",
	priority: "high",
	verdict: "fix",
	confidence: "high",
	summary: "Start playback once the first stem decodes",
	diagnosis: "The transport waits for every stem.",
	risk: "Low.",
	recommendation: "Start on the first decoded stem.",
	question: "",
	files: ["src/lib/audio/engine.ts"],
	publicSummary: "p",
	outcome: "pr",
	pr: "https://github.com/kevinpeckham/stem-shovel/pull/300",
	warnings: [],
	costUsd: 0.5,
	durationMs: 1000,
	...over,
});

const input = {
	date: "2026-11-29",
	records: [
		record({}),
		record({
			id: "bugBBBB0001",
			outcome: "needs-input",
			verdict: "needs-input",
			priority: "medium",
			summary: "Export names files by song title",
			report: {
				title: "Weird <file> names",
				body: "My files are called\n<script>alert(1)</script>",
				pageUrl: "https://www.stemshovel.com/band/x",
				userAgent: "UA",
				createdAt: 1,
			},
			diagnosis: "It uses the slug.",
			question: "Should exports use the song's title or its slug?",
			pr: undefined,
		}),
		record({
			id: "bugCCCC0001",
			outcome: "proposed",
			summary: "Guard the meter",
			notOpenedBecause:
				"confidence medium at priority high (high needed, or medium for an urgent report)",
			patch: ".report-triage/bugCCCC0001.patch",
			pr: undefined,
		}),
		record({
			id: "bugDDDD0001",
			outcome: "no-action",
			verdict: "no-action",
			report: {
				title: "Old bug",
				body: "x",
				pageUrl: "",
				userAgent: "",
				createdAt: 1,
			},
			recommendation: "Already fixed on dev\nby the v0.272.1 release.",
			pr: undefined,
		}),
	],
	backlog: {
		titles: ["Mandolin tunings"],
		pr: "https://github.com/kevinpeckham/stem-shovel/pull/301",
	},
	failures: [{ what: "bugEEEE0001", error: "claude exited 1 without JSON:\nlong trace" }],
	waiting: 3,
};

describe("reportTriageDigest", () => {
	test("the subject counts what is new, and carries no user text", () => {
		const { subject } = reportTriageDigest(input);
		expect(subject).toBe(
			"Report triage 2026-11-29: 4 reports, 1 pull request, 1 needs you, 1 to the backlog, 1 failed",
		);
		expect(subject).not.toMatch(/Play|Weird|Mandolin/);
	});
	test("reports the triage closed (its fix merged and on production) are counted in the subject and listed with their pull request or commit, escaped", () => {
		const commit = `https://github.com/kevinpeckham/stem-shovel/commit/${"a1".repeat(20)}`;
		const closed = [
			{
				id: "bugCCCC0001",
				title: "Play <b>does</b> nothing",
				fix: "https://github.com/kevinpeckham/stem-shovel/pull/300",
			},
			{ id: "bugCCCC0002", title: "Fixed by hand", fix: commit },
		];
		const d = reportTriageDigest({ ...input, records: [], closed });
		expect(d.subject).toContain("2 closed");
		expect(d.text).toContain("## Closed: the fix is on production");
		expect(d.text).toContain(
			"- Play <b>does</b> nothing (report bugCCCC0001): https://github.com/kevinpeckham/stem-shovel/pull/300",
		);
		expect(d.text).toContain(`- Fixed by hand (report bugCCCC0002): ${commit}`);
		expect(d.html).toContain("Play &lt;b&gt;does&lt;/b&gt; nothing (report bugCCCC0001)");
		expect(d.html).toContain('<a href="https://github.com/kevinpeckham/stem-shovel/pull/300">');
		expect(d.html).toContain(`<a href="${commit}">`);
		// Nothing closed: the section still says so, and the subject leaves it out.
		const none = reportTriageDigest({ ...input, records: [] });
		expect(none.subject).not.toContain("closed");
		expect(none.text).toMatch(/## Closed: the fix is on production\n\nNone\./);
	});
	test("the sections come in order", () => {
		const { text } = reportTriageDigest(input);
		const order = [
			"Needs your direction",
			"Pull requests opened",
			"Fixes proposed but not opened",
			"No action",
			"Added to the backlog",
			"Failures",
			"3 open bug reports are still waiting",
		].map((s) => text.indexOf(s));
		expect(order.every((i) => i >= 0)).toBe(true);
		expect([...order].sort((a, b) => a - b)).toEqual(order);
	});
	test("a report that needs direction shows its priority, its own words, the page, the diagnosis and the question", () => {
		const { text } = reportTriageDigest(input);
		const section = text.slice(
			text.indexOf("Needs your direction"),
			text.indexOf("Pull requests opened"),
		);
		expect(section).toContain("[medium] Export names files by song title");
		expect(section).toContain("Weird <file> names");
		expect(section).toContain("> My files are called");
		expect(section).toContain("https://www.stemshovel.com/band/x");
		expect(section).toContain("It uses the slug.");
		expect(section).toContain("Should exports use the song's title or its slug?");
	});
	test("pull requests, proposals with their reason, no action in one line, backlog and failures", () => {
		const { text } = reportTriageDigest(input);
		expect(text).toContain(
			"- Start playback once the first stem decodes: https://github.com/kevinpeckham/stem-shovel/pull/300 (priority high, confidence high)",
		);
		expect(text).toContain(
			"- Guard the meter (report bugCCCC0001): not opened because confidence medium at priority high",
		);
		expect(text).toContain(
			"- Old bug (report bugDDDD0001): Already fixed on dev by the v0.272.1 release.",
		);
		expect(text).toContain("- Mandolin tunings");
		expect(text).toContain("Pull request: https://github.com/kevinpeckham/stem-shovel/pull/301");
		expect(text).toContain("- bugEEEE0001: claude exited 1 without JSON:");
		expect(text).not.toContain("long trace");
	});
	test("the HTML escapes every user text and links only http(s) pull request addresses", () => {
		const { html } = reportTriageDigest(input);
		expect(html).not.toContain("<script>");
		expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
		expect(html).toContain("Weird &lt;file&gt; names");
		expect(html).toContain('<a href="https://github.com/kevinpeckham/stem-shovel/pull/300">');
		expect(html).not.toContain('href="https://www.stemshovel.com');
	});
	test("an empty section says none, and a dry run says so in the subject", () => {
		const { subject, text } = reportTriageDigest({
			date: "2026-11-29",
			records: [],
			backlog: { titles: [] },
			failures: [],
			waiting: 0,
			dryRun: true,
		});
		expect(subject).toBe("[dry run] Report triage 2026-11-29: nothing new");
		expect(text).toContain("## Pull requests opened\n\nNone.");
		expect(text).toContain("No open bug report is waiting.");
	});
	test("backlog lines that were not pushed say they would be added", () => {
		const { text } = reportTriageDigest({
			...input,
			backlog: { titles: ["A"], wouldAdd: true },
		});
		expect(text).toContain("Would be added (no pull request this run)");
	});
	test("a javascript: pull request address is never linked", () => {
		const { html } = reportTriageDigest({
			...input,
			records: [record({ pr: "javascript:alert(1)" })],
		});
		expect(html).not.toContain('href="javascript');
	});
});
