import { parseChart } from "barmark";
import { describe, expect, test } from "vite-plus/test";
import { repairChartRead } from "./repairChartRead";

const errorsOf = (text: string) =>
	parseChart(text)
		.diagnostics.filter((d) => d.severity === "error")
		.map((d) => d.message);

describe("repairChartRead", () => {
	test("a read with the reader's known slips has errors as stored and none once repaired", () => {
		// A rehearsal mark sharing its measure's cell, and a hold before any chord.
		const read = "# Song\nkey: C, time: 4/4\n| @A F | C | / G | C |\n";
		expect(errorsOf(read).length).toBeGreaterThan(0);
		expect(errorsOf(repairChartRead(read))).toEqual([]);
	});

	test("a clean read comes back saying the same thing", () => {
		const read = "# Song\nkey: C, time: 4/4\n| F | C | G | C |\n";
		const bars = (text: string) => parseChart(text).bars.map((b) => b.slots.length);
		expect(errorsOf(repairChartRead(read))).toEqual([]);
		expect(bars(repairChartRead(read))).toEqual(bars(read));
	});

	test("an empty read stays empty", () => {
		expect(repairChartRead("")).toBe("");
	});
});
