import { describe, expect, test } from "vite-plus/test";
import { type BugReportDigestRow, bugReportDigest } from "./bugReportDigest";

const NOW = Date.UTC(2026, 10, 29, 12);
const DAY = 24 * 60 * 60 * 1000;

function row(overrides: Partial<BugReportDigestRow> = {}): BugReportDigestRow {
	return {
		id: "r1",
		kind: "bug",
		status: "open",
		priority: null,
		title: "The tip stays put when I scroll",
		body: "Open the Arrangements tip.\nScroll the page.",
		pageUrl: "https://www.stemshovel.com/mmkk/projects/badverbs/letter-lands",
		userAgent: "Mozilla/5.0 (Macintosh) Safari/605.1.15",
		response: "",
		flags: "",
		score: 0,
		createdAt: NOW - 3 * DAY,
		...overrides,
	};
}

describe("bugReportDigest", () => {
	test("says so when there is nothing to list", () => {
		expect(bugReportDigest([], { now: NOW })).toBe("No reports.");
	});

	test("a report is numbered, with its title, kind, status, age and date, then its id, page and browser, then its words", () => {
		expect(bugReportDigest([row()], { now: NOW })).toBe(
			[
				"1. The tip stays put when I scroll",
				"   bug · open · 3 days ago (2026-11-26) · id r1",
				"   page: https://www.stemshovel.com/mmkk/projects/badverbs/letter-lands",
				"   browser: Mozilla/5.0 (Macintosh) Safari/605.1.15",
				"",
				"   Open the Arrangements tip.",
				"   Scroll the page.",
			].join("\n"),
		);
	});

	test("reports are separated by a blank line and numbered in the order given", () => {
		const text = bugReportDigest(
			[row(), row({ id: "r2", title: "Second", createdAt: NOW - DAY })],
			{ now: NOW },
		);
		expect(text).toContain(
			"   Scroll the page.\n\n2. Second\n   bug · open · 1 day ago (2026-11-28) · id r2",
		);
	});

	test("today's report reads as today; a missing page or browser has no line", () => {
		const text = bugReportDigest([row({ createdAt: NOW - 1000, pageUrl: "", userAgent: "" })], {
			now: NOW,
		});
		expect(text).toContain("bug · open · today (2026-11-29) · id r1");
		expect(text).not.toContain("page:");
		expect(text).not.toContain("browser:");
	});

	test("a priority, a vote score, flagged words and the admin's response show when there are any", () => {
		const text = bugReportDigest(
			[
				row({
					kind: "feature",
					priority: "high",
					score: 4,
					flags: "damn",
					approvedAt: NOW - 2 * 24 * 60 * 60 * 1000,
					response: "Planned for the next release.\nThanks.",
				}),
			],
			{ now: NOW },
		);
		expect(text).toContain(
			"feature · open · approved 2026-11-27 · high priority · score +4 · 3 days ago",
		);
		expect(text).toContain("   flagged words: damn");
		expect(text).toContain("   response: Planned for the next release.\n             Thanks.");
	});

	test("who reported it is left out unless the row carries it", () => {
		expect(bugReportDigest([row()], { now: NOW })).not.toContain("reporter:");
		const text = bugReportDigest(
			[row({ reporter: "Pat (pat@example.com)", contactEmail: "pat@example.com" })],
			{ now: NOW },
		);
		expect(text).toContain("   reporter: Pat (pat@example.com)");
		expect(text).toContain("   may be emailed at: pat@example.com");
	});
});
