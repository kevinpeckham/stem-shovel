import { describe, expect, it } from "vite-plus/test";
import { barGrid, secondsAtBar } from "#lib/audio/measures.js";
import { snapRowsToBars } from "./snapRowsToBars";

// 180 bpm 4/4 from 1.6665: a bar is 1.3333 s.
const grid = barGrid(
	[
		{ kind: "tempo", start: 0, value: "180" },
		{ kind: "meter", start: 0, value: "4/4" },
	],
	1.6665,
)!;
const bar = (n: number) => secondsAtBar(grid, n);
/** The editors' helpers, stood in for: the row's own seconds, and seconds to four places as its text. */
const pos = {
	rowSeconds: (row: { seconds: number | null }) => row.seconds,
	editPos: (seconds: number) => seconds.toFixed(4),
};
const row = (name: string, seconds: number | null) => ({
	name,
	time: seconds === null ? "soon" : pos.editPos(seconds),
	shown: seconds === null ? "" : pos.editPos(seconds),
	seconds,
});

describe("snapRowsToBars", () => {
	it("moves each start that slipped off a bar line onto it, text and seconds, and counts them", () => {
		const rows = [
			row("Verse", bar(5)),
			row("Bridge", bar(9) + 0.0392),
			row("Solo", bar(13) - 0.02),
		];
		const out = snapRowsToBars(rows, grid, pos);
		expect(out.moved).toBe(2);
		expect(out.rows[0]).toBe(rows[0]);
		expect(out.rows[1]).toEqual({
			name: "Bridge",
			time: pos.editPos(bar(9)),
			shown: pos.editPos(bar(9)),
			seconds: bar(9),
		});
		expect(out.rows[2]!.seconds).toBeCloseTo(bar(13), 6);
	});

	it("leaves a start out in the bar, a row that is not a position, and a row at 0:00 before bar 1", () => {
		const rows = [row("Pickup", bar(5) - 1 / 6), row("Later", null), row("Intro", 0)];
		const out = snapRowsToBars(rows, grid, pos);
		expect(out.moved).toBe(0);
		expect(out.rows).toEqual(rows);
	});

	it("moves nothing without a bar grid", () => {
		const rows = [row("Bridge", bar(9) + 0.0392)];
		expect(snapRowsToBars(rows, null, pos)).toEqual({ rows, moved: 0 });
	});

	it("moves only the rows it is told may move", () => {
		const rows = [row("tempo", bar(9) + 0.0392), row("key", bar(9) + 0.0392)];
		const out = snapRowsToBars(rows, grid, pos, (r) => r.name === "key");
		expect(out.moved).toBe(1);
		expect(out.rows[0]).toBe(rows[0]);
		expect(out.rows[1]!.seconds).toBeCloseTo(bar(9), 6);
	});
});
