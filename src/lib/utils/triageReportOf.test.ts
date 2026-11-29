import { describe, expect, test } from "vite-plus/test";
import { triageReportOf } from "./triageReportOf";

const row = {
	id: "V1StGXR8_Z5jdHi6B-myT",
	kind: "bug",
	status: "open",
	priority: "high",
	title: "Playback stops",
	body: "It stops after a minute.",
	page_url: "https://www.stemshovel.com/band/projects/album/song",
	user_agent: "Mozilla/5.0",
	flags: "",
	response: "",
	score: 2,
	created_at: 1_764_000_000_000,
	approved_at: null,
};

describe("triageReportOf", () => {
	test("maps a bug_report row (snake_case columns, ms integers) to a report", () => {
		expect(triageReportOf(row)).toEqual({
			id: "V1StGXR8_Z5jdHi6B-myT",
			kind: "bug",
			status: "open",
			priority: "high",
			title: "Playback stops",
			body: "It stops after a minute.",
			pageUrl: "https://www.stemshovel.com/band/projects/album/song",
			userAgent: "Mozilla/5.0",
			flags: "",
			response: "",
			score: 2,
			createdAt: 1_764_000_000_000,
			approvedAt: null,
		});
	});
	test("never carries who filed it, whatever else the row has", () => {
		const report = triageReportOf({
			...row,
			user_id: "u1",
			contact_email: "someone@example.com",
			reporter_name: "Someone",
			reporter_email: "someone@example.com",
			email: "x@example.com",
			name: "X",
		});
		expect(Object.keys(report).sort()).toEqual(
			[
				"approvedAt",
				"body",
				"createdAt",
				"flags",
				"id",
				"kind",
				"pageUrl",
				"priority",
				"response",
				"score",
				"status",
				"title",
				"userAgent",
			].sort(),
		);
		expect(JSON.stringify(report)).not.toMatch(/someone|example\.com/);
	});
	test("an approved request keeps its approval time; Dates and bigints become ms numbers", () => {
		const r = triageReportOf({
			...row,
			kind: "feature",
			created_at: new Date(1_000),
			approved_at: 2_000n,
			score: 3n,
		});
		expect(r.createdAt).toBe(1_000);
		expect(r.approvedAt).toBe(2_000);
		expect(r.score).toBe(3);
	});
	test("missing or null text columns become empty strings; an empty priority is null", () => {
		const r = triageReportOf({ id: "abcdefgh", created_at: 5, priority: "" });
		expect(r).toMatchObject({
			kind: "",
			status: "",
			priority: null,
			title: "",
			body: "",
			pageUrl: "",
			userAgent: "",
			flags: "",
			response: "",
			score: 0,
			createdAt: 5,
			approvedAt: null,
		});
	});
});
