import { describe, expect, it } from "vite-plus/test";
import { chartHash, type TimingMap } from "@barmark/sync";
import {
	barAt,
	barGrid,
	formatPosition,
	parsePosition,
	secondsAtBar,
} from "#lib/audio/measures.js";
import type { SongChange } from "#lib/val/SongChangeSchema.js";
import { barGridOfTiming, songGrid } from "./barGridOfTiming";

const mapOf = (starts: number[], end: number, extra: Partial<TimingMap> = {}): TimingMap => ({
	format: "barmark-timing",
	version: 1,
	chart: { bars: starts.length, hash: "h" },
	source: "detected",
	bars: starts.map((start, i) => ({ bar: i + 1, start })),
	end,
	...extra,
});

const declared: SongChange[] = [
	{ kind: "tempo", start: 0, value: "120" },
	{ kind: "meter", start: 0, value: "4/4" },
];

describe("barGridOfTiming", () => {
	it("puts every bar line on an entry's start", () => {
		const starts = [0.5, 2.5, 4.4, 6.5];
		const grid = barGridOfTiming(mapOf(starts, 8.6), [])!;
		expect(grid.startAt).toBe(0.5);
		expect(grid.meters).toEqual([{ start: 0, beatsPerBar: 4 }]);
		expect(grid.tempos[0]).toEqual({ start: 0.5, bpm: 120 });
		starts.forEach((s, i) => {
			expect(secondsAtBar(grid, i + 1)).toBeCloseTo(s, 9);
			expect(barAt(grid, s + 1e-6)).toMatchObject({ bar: i + 1, beat: 1 });
		});
		// The last bar runs to the map's end.
		expect(grid.tempos.at(-1)!.bpm).toBeCloseTo((4 * 60) / 2.1, 9);
		expect(barAt(grid, 8.6 + 1e-6)).toMatchObject({ bar: 5, beat: 1 });
	});

	it("takes the beats per bar from the song's meter changes", () => {
		const grid = barGridOfTiming(mapOf([0, 3, 5], 7), [
			{ kind: "meter", start: 0, value: "3/4" },
			{ kind: "meter", start: 5, value: "6/8" },
		])!;
		expect(grid.tempos.map((t) => t.bpm)).toEqual([60, 90, 180]);
		expect(barAt(grid, 5.0001)).toMatchObject({ bar: 3, beat: 1 });
	});

	it("ends the last bar at its own end when it has one", () => {
		const map = mapOf([0, 2], 5);
		map.bars[1]!.end = 4;
		expect(barGridOfTiming(map, [])!.tempos[1]!.bpm).toBe(120);
	});

	it("reads bar 1 at 0:00 when the map's bar 1 sits just before it", () => {
		// A repaired alignment put bar 1 at -0.046 s; the song's 4/4 starts at 0:00.
		const map = mapOf([-0.046, 1.773, 3.591, 5.409], 7.227);
		const grid = barGridOfTiming(map, declared)!;
		expect(grid.meters[0]!.start).toBe(-0.046);
		expect(barAt(grid, 0)).toMatchObject({ bar: 1, beat: 1 });
		expect(barAt(grid, 1.8)).toMatchObject({ bar: 2, beat: 1 });
	});

	it("counts repeated bars in recording order", () => {
		const map = mapOf([0, 2, 4], 6);
		map.bars = [
			{ bar: 1, start: 0 },
			{ bar: 2, start: 2 },
			{ bar: 1, start: 4 },
		];
		expect(barAt(barGridOfTiming(map, [])!, 4.0001).bar).toBe(3);
	});

	describe("the count beside a chart (Kevin, 2026-12-07: the transport counts the cursor's position, never the chart's written numbers)", () => {
		const chart = "|: C | G :|\n| Am |";
		const repeat = (hash: string) => mapOf([0, 2, 4, 6, 8], 10, { chart: { bars: 5, hash } });
		it("a repeat's second pass counts on: play positions, with the chart's text or without", () => {
			for (const grid of [
				barGridOfTiming(repeat(chartHash(chart)), [], chart)!,
				barGridOfTiming(repeat(chartHash(chart)), [])!,
				songGrid([], 0, repeat(chartHash(chart)), true, chart)!,
			]) {
				expect(grid).not.toHaveProperty("written");
				expect(formatPosition("bars", 4.0001, { fps: 25, grid })).toBe("3 | 1");
				expect(formatPosition("bars", 8.0001, { fps: 25, grid })).toBe("5 | 1");
				expect(parsePosition("3|1", { fps: 25, grid })).toBeCloseTo(4, 9);
			}
		});

		const pickup = "time: 4/4\n| [1/4] D |\n| G | A | D |";
		const withPickup = (hash: string) =>
			mapOf([0, 0.5, 2.5, 4.5], 6.5, { chart: { bars: 4, hash } });
		it("a pickup is before bar 1: bar 1 starts at the first full bar, the pickup counts as bar 0", () => {
			const grid = barGridOfTiming(withPickup(chartHash(pickup)), [], pickup)!;
			expect(grid.startAt).toBe(0.5);
			expect(barAt(grid, 0.1).bar).toBe(0);
			expect(barAt(grid, 0.5001)).toMatchObject({ bar: 1, beat: 1 });
			expect(barAt(grid, 4.5001)).toMatchObject({ bar: 3, beat: 1 });
			expect(secondsAtBar(grid, 2)).toBeCloseTo(2.5, 9);
			// The pickup's tempo still starts with the pickup, and its meter covers it.
			expect(grid.tempos[0]!.start).toBe(0);
			expect(grid.meters[0]!.start).toBe(0);
		});
		it("a pickup holds the beats the chart writes for it, not a full bar's", () => {
			// One quarter note in 4/4 over half a second is 120, the tempo of the bars after it; a full bar's
			// beats over that half second would be 480, and the count would race through the pickup.
			const grid = barGridOfTiming(withPickup(chartHash(pickup)), [], pickup)!;
			expect(grid.tempos[0]!.bpm).toBeCloseTo(120, 9);
			expect(barAt(grid, 0.05)).toMatchObject({ bar: 0, beat: 4 });
			expect(barAt(grid, 0.45)).toMatchObject({ bar: 0, beat: 4 });
			// Bar 0 is a whole bar back from bar 1: its first three beats are before the recording.
			expect(secondsAtBar(grid, 0, 4)).toBeCloseTo(0, 9);
			expect(secondsAtBar(grid, 0)).toBeCloseTo(-1.5, 9);
		});
		it("a lead-in before the pickup counts back at the pickup's tempo", () => {
			// Three seconds of count-in, then the pickup: 0:00 is seven beats before bar 1, the second beat of bar -1.
			const late = mapOf([3, 3.5, 5.5, 7.5], 9.5, { chart: { bars: 4, hash: chartHash(pickup) } });
			const grid = barGridOfTiming(late, [], pickup)!;
			expect(barAt(grid, 0.25)).toMatchObject({ bar: -1, beat: 2 });
			expect(barAt(grid, 2.75)).toMatchObject({ bar: 0, beat: 3 });
			expect(barAt(grid, 3.25)).toMatchObject({ bar: 0, beat: 4 });
		});
		it("a pickup in a compound meter is its share of the bar after it", () => {
			// Two eighths of a 6/8 bar: a third of the bar's six beats.
			const compound = "time: 6/8\n| [2/8] D |\n| G | A | D |";
			const six: SongChange[] = [{ kind: "meter", start: 0, value: "6/8" }];
			const map = mapOf([0, 0.5, 2, 3.5], 5, { chart: { bars: 4, hash: chartHash(compound) } });
			const grid = barGridOfTiming(map, six, compound)!;
			expect(grid.tempos[0]!.bpm).toBeCloseTo(240, 9);
			expect(grid.tempos[1]!.bpm).toBeCloseTo(240, 9);
			expect(barAt(grid, 0.1)).toMatchObject({ bar: 0, beat: 5 });
			expect(barAt(grid, 0.4)).toMatchObject({ bar: 0, beat: 6 });
		});
		it("a pickup the map was not built for, or no chart text, counts from the map's first bar", () => {
			expect(barGridOfTiming(withPickup("other"), [], pickup)!.startAt).toBe(0);
			expect(barGridOfTiming(withPickup(chartHash(pickup)), [])!.startAt).toBe(0);
			expect(barGridOfTiming(repeat(chartHash(chart)), [], chart)!.startAt).toBe(0);
		});
		it("a chart that is only its pickup counts it as bar 1", () => {
			const only = "time: 4/4\n| [1/4] D |";
			const map = mapOf([0], 0.5, { chart: { bars: 1, hash: chartHash(only) } });
			expect(barGridOfTiming(map, [], only)!.startAt).toBe(0);
		});
	});

	describe("a bar the chart writes a length of its own for (`[2/4]` in 4/4)", () => {
		const of = (chart: string, starts: number[], end: number, changes: SongChange[] = []) =>
			barGridOfTiming(
				mapOf(starts, end, { chart: { bars: starts.length, hash: chartHash(chart) } }),
				changes,
				chart,
			)!;
		const short = "time: 4/4\n| C | [2/4] G | Am | F |";

		it("holds the beats the chart writes for it: the count does not race through it, and the bars after it keep their lines", () => {
			// Two seconds a bar, one for the 2/4 bar: 120 throughout (a full bar's beats over that second would be 240).
			const grid = of(short, [0, 2, 3, 5], 7);
			expect(grid.tempos.map((t) => Math.round(t.bpm))).toEqual([120, 120, 120, 120]);
			expect(grid.meters).toEqual([
				{ start: 0, beatsPerBar: 4 },
				{ start: 2, beatsPerBar: 2 },
				{ start: 3, beatsPerBar: 4 },
			]);
			expect(barAt(grid, 2.0001)).toMatchObject({ bar: 2, beat: 1 });
			expect(barAt(grid, 2.6)).toMatchObject({ bar: 2, beat: 2 });
			expect(barAt(grid, 3.0001)).toMatchObject({ bar: 3, beat: 1 });
			expect(barAt(grid, 4.6)).toMatchObject({ bar: 3, beat: 4 });
			expect(barAt(grid, 5.0001)).toMatchObject({ bar: 4, beat: 1 });
			expect(secondsAtBar(grid, 3)).toBeCloseTo(3, 9);
			expect(secondsAtBar(grid, 4)).toBeCloseTo(5, 9);
		});
		it("each time it is played, in a repeat", () => {
			const grid = of("time: 4/4\n|: C | [2/4] G :|\n| F |", [0, 2, 3, 5, 6], 8);
			expect(barAt(grid, 2.6)).toMatchObject({ bar: 2, beat: 2 });
			expect(barAt(grid, 5.6)).toMatchObject({ bar: 4, beat: 2 });
			expect(barAt(grid, 6.0001)).toMatchObject({ bar: 5, beat: 1 });
			expect(barAt(grid, 7.6)).toMatchObject({ bar: 5, beat: 4 });
		});
		it("in the song's own beats: half a 6/8 bar is three of its six", () => {
			const six: SongChange[] = [{ kind: "meter", start: 0, value: "6/8" }];
			const grid = of("time: 6/8\n| C | [3/8] G | Am |", [0, 1.5, 2.25], 3.75, six);
			expect(grid.tempos.map((t) => Math.round(t.bpm))).toEqual([240, 240, 240]);
			expect(barAt(grid, 1.9)).toMatchObject({ bar: 2, beat: 2 });
			expect(barAt(grid, 2.2501)).toMatchObject({ bar: 3, beat: 1 });
			expect(barAt(grid, 3.6)).toMatchObject({ bar: 3, beat: 6 });
		});
		it("a longer bar too, and a short last bar", () => {
			const long = of("time: 4/4\n| C | [6/4] G | Am |", [0, 2, 5], 7);
			expect(barAt(long, 4.6)).toMatchObject({ bar: 2, beat: 6 });
			expect(barAt(long, 5.0001)).toMatchObject({ bar: 3, beat: 1 });
			const last = of("time: 4/4\n| C | [2/4] G |", [0, 2], 3);
			expect(last.tempos[1]!.bpm).toBeCloseTo(120, 9);
			expect(barAt(last, 2.6)).toMatchObject({ bar: 2, beat: 2 });
			expect(barAt(last, 3.0001)).toMatchObject({ bar: 3, beat: 1 });
		});
		it("keeps a full bar's beats where the short bar is no whole number of the song's beats", () => {
			// The song says 3/4, the chart 4/4: half a bar is a beat and a half, which no meter counts.
			const three: SongChange[] = [{ kind: "meter", start: 0, value: "3/4" }];
			const grid = of(short, [0, 2, 3, 5], 7, three);
			expect(grid.meters).toEqual([{ start: 0, beatsPerBar: 3 }]);
			expect(barAt(grid, 3.0001)).toMatchObject({ bar: 3, beat: 1 });
			expect(barAt(grid, 5.0001)).toMatchObject({ bar: 4, beat: 1 });
		});
		it("a time signature the chart changes for good is not a bar of its own length: the song's meter counts it", () => {
			const grid = of("time: 4/4\n| C | G |\ntime: 3/4\n| Am | F |", [0, 2, 4, 5.5], 7);
			expect(grid.meters).toEqual([{ start: 0, beatsPerBar: 4 }]);
			expect(barAt(grid, 5.5001)).toMatchObject({ bar: 4, beat: 1 });
		});
		it("without the chart's text, or with another chart's, every bar keeps a full bar's beats", () => {
			const map = mapOf([0, 2, 3, 5], 7, { chart: { bars: 4, hash: chartHash(short) } });
			for (const grid of [
				barGridOfTiming(map, [])!,
				barGridOfTiming({ ...map, chart: { bars: 4, hash: "other" } }, [], short)!,
			]) {
				expect(grid.meters).toEqual([{ start: 0, beatsPerBar: 4 }]);
				expect(Math.round(grid.tempos[1]!.bpm)).toBe(240);
				expect(barAt(grid, 3.0001)).toMatchObject({ bar: 3, beat: 1 });
			}
		});
		it("after a pickup: bar 1 is still the first full bar, and the short bar counts from there", () => {
			const chart = "time: 4/4\n| [1/4] D |\n| G | [2/4] A | D |";
			const grid = of(chart, [0, 0.5, 2.5, 3.5], 5.5);
			expect(grid.startAt).toBe(0.5);
			expect(barAt(grid, 0.25)).toMatchObject({ bar: 0, beat: 4 });
			expect(barAt(grid, 3.1)).toMatchObject({ bar: 2, beat: 2 });
			expect(barAt(grid, 3.5001)).toMatchObject({ bar: 3, beat: 1 });
		});
	});

	it("is null for an empty map or a span that is not positive", () => {
		expect(barGridOfTiming(mapOf([], 4), [])).toBeNull();
		expect(barGridOfTiming(mapOf([0, 2], 2), [])).toBeNull();
		expect(barGridOfTiming(mapOf([0, 0], 4), [])).toBeNull();
		expect(barGridOfTiming(mapOf([2, 1], 4), [])).toBeNull();
	});
});

describe("songGrid", () => {
	const map = mapOf([1, 3], 5);
	it("follows the map only when asked and it makes a grid", () => {
		expect(songGrid(declared, 0, map, true)).toEqual(barGridOfTiming(map, declared));
		expect(songGrid(declared, 0, map, false)).toEqual(barGrid(declared, 0));
		expect(songGrid(declared, 0, null, true)).toEqual(barGrid(declared, 0));
		expect(songGrid(declared, 0, mapOf([0, 0], 1), true)).toEqual(barGrid(declared, 0));
	});
});
