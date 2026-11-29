import { describe, expect, test } from "vite-plus/test";
import { triageScanOf } from "./triageScanOf";

const base = {
	priority: null,
	title: "t",
	body: "b",
	page_url: "",
	user_agent: "",
	flags: "",
	response: "",
	score: 0,
	approved_at: null,
};

describe("triageScanOf", () => {
	test("open bugs and open approved requests, newest first, split by kind", () => {
		const scan = triageScanOf(
			[
				{ ...base, id: "bugOld0001", kind: "bug", status: "open", created_at: 1 },
				{ ...base, id: "bugNew0001", kind: "bug", status: "open", created_at: 3 },
				{ ...base, id: "bugDone001", kind: "bug", status: "complete", created_at: 4 },
				{ ...base, id: "bugShut001", kind: "bug", status: "closed", created_at: 5 },
				{
					...base,
					id: "featOk0001",
					kind: "feature",
					status: "open",
					created_at: 2,
					approved_at: 9,
				},
				{ ...base, id: "featNo0001", kind: "feature", status: "open", created_at: 6 },
				{
					...base,
					id: "featDone01",
					kind: "feature",
					status: "complete",
					created_at: 7,
					approved_at: 8,
				},
			],
			1234,
		);
		expect(scan.generatedAt).toBe(1234);
		expect(scan.bugs.map((r) => r.id)).toEqual(["bugNew0001", "bugOld0001"]);
		expect(scan.features.map((r) => r.id)).toEqual(["featOk0001"]);
	});
	test("no rows: two empty lists", () => {
		expect(triageScanOf([], 1)).toEqual({ generatedAt: 1, bugs: [], features: [] });
	});
});
