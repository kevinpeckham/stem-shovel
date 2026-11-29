import { describe, expect, test } from "vite-plus/test";
import { backlogLine } from "./backlogLine";

const request = {
	id: "featOk000001",
	title: "Mandolin tunings",
	body: "Please add GDAE mandolin tuning to the tuner.\nAnd banjo.",
	createdAt: Date.UTC(2026, 10, 20, 15),
	approvedAt: Date.UTC(2026, 10, 22, 9),
};

describe("backlogLine", () => {
	test("one Markdown list line: title, id, filed and approved dates, the body's start", () => {
		expect(backlogLine(request)).toBe(
			"- **Mandolin tunings** (request `featOk000001`, filed 2026-11-20, approved 2026-11-22): Please add GDAE mandolin tuning to the tuner. And banjo.",
		);
	});
	test("the body is cut at 200 characters and both texts are sanitized", () => {
		const line = backlogLine({ ...request, title: "**Big** <script>", body: "x".repeat(300) });
		expect(line).toContain("**\\*\\*Big\\*\\* \\<script\\>**");
		expect(line.endsWith(`${"x".repeat(199)}…`)).toBe(true);
		expect(line).not.toContain("\n");
	});
	test("no approval date shows as not approved, and an empty body leaves no dangling colon", () => {
		expect(backlogLine({ ...request, approvedAt: null, body: "  " })).toBe(
			"- **Mandolin tunings** (request `featOk000001`, filed 2026-11-20, not approved)",
		);
	});
});
