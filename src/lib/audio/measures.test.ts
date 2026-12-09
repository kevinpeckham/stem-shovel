import type { SongChange } from "#lib/val/SongChangeSchema.js";
import { describe, expect, test } from "vite-plus/test";
import {
	barAt,
	barGrid,
	beatsBetween,
	beatTempoAt,
	secondsAfterBeats,
	tempoAt,
	tempoSteadyAcross,
	type BarGrid,
	formatBarSpan,
	formatPosition,
	widestPosition,
	parsePosition,
	barSecondsAt,
	secondsAtBar,
	snapToAnchor,
	snapToDownbeat,
	slippedBarLine,
	nextBeatAt,
	countInBeats,
} from "./measures";

const changes: SongChange[] = [
	{ kind: "tempo", start: 0, value: "120" },
	{ kind: "meter", start: 0, value: "4/4" },
	{ kind: "tempo", start: 8, value: "60" },
	{ kind: "meter", start: 16, value: "3/4" },
];

describe("barGrid", () => {
	test("needs a tempo and a meter", () => {
		expect(barGrid([{ kind: "tempo", start: 0, value: "120" }], null)).toBeNull();
		expect(barGrid([{ kind: "meter", start: 0, value: "4/4" }], null)).toBeNull();
		expect(barGrid(changes, null)).not.toBeNull();
	});
	test("ignores unusable values", () => {
		expect(
			barGrid(
				[
					{ kind: "tempo", start: 0, value: "fast" },
					{ kind: "meter", start: 0, value: "4/4" },
				],
				null,
			),
		).toBeNull();
	});
});

describe("barAt", () => {
	const grid = barGrid(changes, 2)!; // bar 1 at 2 s
	const pos = (t: number) => {
		const p = barAt(grid, t);
		return `${p.bar}|${p.beat}`;
	};
	test("counts from the start, through a tempo change and a meter change", () => {
		expect(pos(2)).toBe("1|1");
		expect(pos(3.5)).toBe("1|4");
		expect(pos(4)).toBe("2|1");
		expect(pos(8)).toBe("4|1"); // 6 s at 120 bpm = 12 beats = 3 bars
		expect(pos(10)).toBe("4|3"); // 2 s at 60 bpm = 2 beats
		expect(pos(16)).toBe("6|1"); // 8 s at 60 bpm = 8 beats = 2 bars
		expect(pos(19)).toBe("7|1"); // 3/4 from here: 3 beats a bar
		expect(pos(20)).toBe("7|2");
	});
	test("a meter with a beat unit counts quarter-note tempo in beats of that note: 6/8 at 120 is a bar and a half a second", () => {
		const g: BarGrid = {
			tempos: [{ start: 0, bpm: 120 }],
			meters: [
				{ start: 0, beatsPerBar: 6, beatUnit: 8 },
				{ start: 6, beatsPerBar: 4, beatUnit: 4 },
			],
			startAt: 0,
		};
		expect(barAt(g, 1.5)).toEqual({ bar: 2, beat: 1, fraction: 0 });
		expect(barAt(g, 0.75)).toEqual({ bar: 1, beat: 4, fraction: 0 });
		expect(secondsAtBar(g, 3)).toBe(3);
		expect(secondsAtBar(g, 1, 2)).toBe(0.25);
		expect(nextBeatAt(g, 0.1).at).toBe(0.25);
		expect(beatTempoAt(g, 1)).toBe(240);
		// Four bars of 6/8 by 6 s, then 4/4 at the same tempo: bar 5 opens at 6 s, bar 6 at 8 s.
		expect(barAt(g, 6)).toEqual({ bar: 5, beat: 1, fraction: 0 });
		expect(secondsAtBar(g, 6)).toBe(8);
		expect(beatTempoAt(g, 7)).toBe(120);
	});
	test("runs through bar 0 before the start, like a DAW", () => {
		expect(pos(0)).toBe("0|1");
		expect(pos(1.5)).toBe("0|4");
	});
	test("a downbeat stored to a tenth of a millisecond still reads as beat 1", () => {
		// 68 bpm: bar 21 begins at 70.588235…, saved as 70.5882 (data.ts rounds starts).
		const grid = barGrid(
			[
				{ kind: "tempo", start: 0, value: "68" },
				{ kind: "meter", start: 0, value: "4/4" },
			],
			null,
		)!;
		expect(barAt(grid, 70.5882)).toMatchObject({ bar: 21, beat: 1 });
		expect(barAt(grid, 56.4706)).toMatchObject({ bar: 17, beat: 1 });
	});
	test("secondsAtBar inverts it exactly", () => {
		for (const t of [0, 2, 3.5, 8, 10, 16, 19, 20.25]) {
			const p = barAt(grid, t);
			expect(secondsAtBar(grid, p.bar, p.beat, p.fraction)).toBeCloseTo(t, 6);
		}
	});
});

describe("meter changes stored to a tenth of a millisecond", () => {
	// A real song: 180 bpm from 2 s, 5/4 and 3/4 alternating, the changes on bar lines whose
	// seconds repeat (35.333…, 160.666…) and are stored rounded.
	const grid = barGrid(
		[
			{ kind: "meter", start: 0, value: "5/4" },
			{ kind: "tempo", start: 0, value: "180" },
			{ kind: "meter", start: 35.3333, value: "3/4" },
			{ kind: "meter", start: 51.3333, value: "5/4" },
			{ kind: "meter", start: 78, value: "3/4" },
			{ kind: "meter", start: 134, value: "5/4" },
			{ kind: "meter", start: 160.6667, value: "3/4" },
		] as SongChange[],
		2,
	)!;

	test("the count never skips a bar at a change whose time rounded up", () => {
		const bars = [35.2, 35.4, 51.2, 51.4, 77.9, 78.1, 133.9, 134.1, 160.5, 160.7].map(
			(t) => barAt(grid, t).bar,
		);
		expect(bars).toEqual([20, 21, 36, 37, 52, 53, 108, 109, 124, 125]);
	});

	test("seeking by bar agrees with the count", () => {
		expect(secondsAtBar(grid, 53)).toBeCloseTo(78, 3);
		expect(secondsAtBar(grid, 125)).toBeCloseTo(160.6667, 3);
		expect(barAt(grid, secondsAtBar(grid, 126)).bar).toBe(126);
	});
});

describe("nextBeatAt", () => {
	const grid = {
		tempos: [{ start: 0, bpm: 120 }],
		meters: [{ start: 0, beatsPerBar: 4 }],
		startAt: 1,
	};
	test("the beat under a position when it sits on one, else the next", () => {
		expect(nextBeatAt(grid, 1)).toEqual({ at: 1, accent: true, bar: 1, beat: 1 });
		expect(nextBeatAt(grid, 1.1)).toEqual({ at: 1.5, accent: false, bar: 1, beat: 2 });
		expect(nextBeatAt(grid, 2.5)).toEqual({ at: 2.5, accent: false, bar: 1, beat: 4 });
		expect(nextBeatAt(grid, 2.6)).toEqual({ at: 3, accent: true, bar: 2, beat: 1 });
		// A hair before a line reads as the line (barAt's slack).
		expect(nextBeatAt(grid, 2.99995).at).toBeCloseTo(3, 9);
	});
	test("counts down through bar 0 before the start, accents on its own downbeat", () => {
		expect(nextBeatAt(grid, 0)).toEqual({ at: 0, accent: false, bar: 0, beat: 3 });
		expect(nextBeatAt(grid, -1)).toEqual({ at: -1, accent: true, bar: 0, beat: 1 });
	});
	test("follows a tempo change", () => {
		const g = {
			...grid,
			startAt: 0,
			tempos: [
				{ start: 0, bpm: 120 },
				{ start: 2, bpm: 60 },
			],
		};
		expect(nextBeatAt(g, 2.1).at).toBeCloseTo(3, 9);
	});
});

describe("countInBeats", () => {
	const grid = {
		tempos: [{ start: 0, bpm: 120 }],
		meters: [{ start: 0, beatsPerBar: 4 }],
		startAt: 0,
	};
	test("a bar before the start: four beats counting down, held for the whole bar", () => {
		const c = countInBeats(grid, 0, 1);
		expect(c.beats.map((b) => [b.at, b.left])).toEqual([
			[-2, 4],
			[-1.5, 3],
			[-1, 2],
			[-0.5, 1],
		]);
		expect(c.hold).toBe(2);
	});
	test("two bars count eight down to one; none counts nothing", () => {
		const c = countInBeats(grid, 0, 2);
		expect(c.beats).toHaveLength(8);
		expect(c.beats[0]).toEqual({ at: -4, left: 8 });
		expect(c.beats[4]).toEqual({ at: -2, left: 4 });
		expect(countInBeats(grid, 0, 0)).toEqual({ beats: [], hold: 0 });
	});
	test("from mid-bar the count-in leads to the next beat line, the stems entering before it", () => {
		// 2.25 s is bar 2, beat 1 and a half: the entry is beat 2 at 2.5; the four beats before it are 0.5 s to 2 s.
		const c = countInBeats(grid, 2.25, 1);
		expect(c.beats.map((b) => b.at)).toEqual([0.5, 1, 1.5, 2]);
		expect(c.beats.map((b) => b.left)).toEqual([4, 3, 2, 1]);
		expect(c.hold).toBeCloseTo(1.75, 9);
	});
	test("with bar 1 after leading silence the count-in sits in the silence and the hold shrinks", () => {
		const late = { ...grid, startAt: 1 };
		const c = countInBeats(late, 0, 1);
		expect(c.beats.map((b) => b.at)).toEqual([-1, -0.5, 0, 0.5]);
		expect(c.hold).toBe(1);
	});
});

describe("snapToDownbeat", () => {
	// 120 bpm 4/4: a bar is 2 s, a beat 0.5 s.
	const grid = barGrid(changes.slice(0, 2), null)!;
	test("a time on the and of four goes to the next bar; a beat late comes back to this one", () => {
		expect(snapToDownbeat(grid, 3.75)).toBe(4);
		expect(snapToDownbeat(grid, 4.4)).toBe(4);
		expect(snapToDownbeat(grid, 4)).toBe(4);
	});
	test("a time in the middle of the bar stays where it is", () => {
		expect(snapToDownbeat(grid, 5)).toBe(5);
		expect(snapToDownbeat(grid, 4.8)).toBe(4.8);
	});
	test("counts beats, so a slow tempo snaps across more seconds", () => {
		const slow = barGrid(
			[
				{ kind: "tempo", start: 0, value: "60" },
				{ kind: "meter", start: 0, value: "4/4" },
			],
			null,
		)!;
		expect(snapToDownbeat(slow, 7.2)).toBe(8);
		expect(snapToDownbeat(slow, 6.4)).toBe(6.4);
	});
	test("before the start and in a bar before it, unchanged", () => {
		const late = barGrid(changes.slice(0, 2), 10)!;
		expect(snapToDownbeat(late, 3)).toBe(3);
		expect(snapToDownbeat(late, 11.8)).toBe(12);
	});
});

describe("slippedBarLine", () => {
	// 180 bpm 4/4 from 1.6665: a beat is a third of a second, a bar 1.3333 s; bar 3 begins at 4.3332.
	const grid = barGrid(
		[
			{ kind: "tempo", start: 0, value: "180" },
			{ kind: "meter", start: 0, value: "4/4" },
		],
		1.6665,
	)!;
	const bar3 = secondsAtBar(grid, 3);
	test("a start a fraction of a beat late or early belongs on its bar line", () => {
		expect(slippedBarLine(grid, bar3 + 0.0392)).toBeCloseTo(bar3, 6);
		expect(slippedBarLine(grid, bar3 - 0.05)).toBeCloseTo(bar3, 6);
	});
	test("a start on its bar line has not slipped, nor one stored to the ten-thousandth of a second", () => {
		expect(slippedBarLine(grid, bar3)).toBeNull();
		expect(slippedBarLine(grid, Math.round(bar3 * 10_000) / 10_000)).toBeNull();
	});
	test("a start put out in the bar on purpose stays: a sixteenth or an eighth before the line, beat three", () => {
		expect(slippedBarLine(grid, bar3 - 1 / 12)).toBeNull();
		expect(slippedBarLine(grid, bar3 - 1 / 6)).toBeNull();
		expect(slippedBarLine(grid, bar3 + 2 / 3)).toBeNull();
	});
	test("before bar 1 nothing has a bar line to slip from", () => {
		expect(slippedBarLine(grid, 0)).toBeNull();
		expect(slippedBarLine(grid, 1.63)).toBeNull();
	});
});

describe("snapToAnchor / barSecondsAt", () => {
	test("moves onto the nearest anchor within reach, else stays", () => {
		expect(snapToAnchor(31, [0, 30, 60], 2)).toBe(30);
		expect(snapToAnchor(29.5, [0, 30, 60], 2)).toBe(30);
		expect(snapToAnchor(33, [0, 30, 60], 2)).toBe(33);
		expect(snapToAnchor(45, [], 2)).toBe(45);
	});
	test("a bar's length follows the tempo and meter in force", () => {
		const grid = barGrid(changes, null)!;
		expect(barSecondsAt(grid, 1)).toBeCloseTo(2);
		expect(barSecondsAt(grid, 9)).toBeCloseTo(4);
		expect(barSecondsAt(grid, 17)).toBeCloseTo(3);
	});
});

describe("parsePosition / formatPosition", () => {
	const grid = barGrid(
		[
			{ kind: "tempo", start: 0, value: "120" },
			{ kind: "meter", start: 0, value: "4/4" },
		],
		0,
	)!;
	const ctx = { fps: 25, grid };
	test("detects the format from the text", () => {
		expect(parsePosition("1:23.4", ctx)).toBe(83.4);
		expect(parsePosition("83", ctx)).toBe(83);
		expect(parsePosition("00:01:23.10", ctx)).toBeCloseTo(1.925, 3);
		expect(parsePosition("5|3", ctx)).toBe(9); // 4 bars × 4 beats + 2 beats at 120 bpm
		expect(parsePosition("5|3|0.5", ctx)).toBe(9.25);
		expect(parsePosition("nope", ctx)).toBeNull();
	});
	test("bars need a grid", () => {
		expect(parsePosition("5|3", { fps: 25, grid: null })).toBeNull();
	});
	test("formats in each mode; precise editors keep fractions; plain time still parses", () => {
		expect(parsePosition("1:28.25", ctx)).toBe(88.25);
		expect(formatPosition("timecode", 10, ctx)).toBe("00:10:00.00");
		expect(formatPosition("bars", 88.25, ctx)).toBe("45 | 1");
		expect(formatPosition("bars", 88.25, ctx, { precise: true })).toBe("45 | 1 | 0.5");
		expect(formatPosition("bars", 10, { fps: 25, grid: null })).toBe("00:10:00.00"); // no grid: timecode
	});
	test("round-trips through every format", () => {
		for (const mode of ["timecode", "bars"] as const) {
			const text = formatPosition(mode, 88.25, ctx, { precise: true });
			expect(parsePosition(text, ctx)).toBeCloseTo(88.25, 2);
		}
	});
});

describe("widestPosition", () => {
	const of = (meter: string) =>
		barGrid(
			[
				{ kind: "tempo", start: 0, value: "120" },
				{ kind: "meter", start: 0, value: meter },
			],
			0,
		)!;
	test("in bars: as many digits as the song's last bar and its longest bar's beats", () => {
		// Two seconds a bar: 20 s ends in bar 11, 256.7 s in bar 129.
		expect(widestPosition("bars", 20, { fps: 25, grid: of("4/4") })).toBe("00 | 0");
		expect(widestPosition("bars", 256.7, { fps: 25, grid: of("4/4") })).toBe("000 | 0");
		expect(widestPosition("bars", 10, { fps: 25, grid: of("12/8") })).toBe("0 | 00");
	});
	test("a later meter's longer bar counts", () => {
		const grid = barGrid(
			[
				{ kind: "tempo", start: 0, value: "120" },
				{ kind: "meter", start: 0, value: "4/4" },
				{ kind: "meter", start: 8, value: "12/8" },
			],
			0,
		)!;
		expect(widestPosition("bars", 10, { fps: 25, grid })).toBe("0 | 00");
	});
	test("in timecode, and in bars without a grid: the timecode, which is one width", () => {
		const grid = of("4/4");
		expect(widestPosition("timecode", 256.7, { fps: 25, grid })).toBe(
			formatPosition("timecode", 256.7, { fps: 25, grid }),
		);
		expect(widestPosition("bars", 10, { fps: 25, grid: null })).toBe("00:10:00.00");
	});
});

describe("formatBarSpan", () => {
	const grid = barGrid(
		[
			{ kind: "tempo", start: 0, value: "120" },
			{ kind: "meter", start: 0, value: "4/4" },
		],
		0,
	)!;
	test("bars and leftover beats in the meter where the span starts", () => {
		expect(formatBarSpan(grid, 0, 16)).toBe("8 bars");
		expect(formatBarSpan(grid, 0, 17)).toBe("8 bars 2 beats");
		expect(formatBarSpan(grid, 0, 2)).toBe("1 bar");
		expect(formatBarSpan(grid, 0, 0.5)).toBe("1 beat");
		expect(formatBarSpan(grid, 3, 3)).toBe("0 bars");
	});
});

describe("tempo ramps", () => {
	// 120 to 60 over the first eight seconds, linear in seconds: Reaper's curve, probed in Reaper 7.82 (FINDINGS.md).
	const inTime: BarGrid = {
		tempos: [
			{ start: 0, bpm: 120 },
			{ start: 8, bpm: 60, ramp: "time" },
		],
		meters: [{ start: 0, beatsPerBar: 4 }],
		startAt: 0,
	};
	test("linear in seconds: the mean tempo times the span, the tempo halfway is the mean", () => {
		expect(beatsBetween(inTime, 0, 8)).toBeCloseTo(12, 9);
		expect(tempoAt(inTime, 4)).toBe(90);
		expect(tempoAt(inTime, 2)).toBe(105);
		expect(tempoAt(inTime, 8)).toBe(60);
		expect(tempoAt(inTime, 20)).toBe(60);
		// Reaper's own numbers for the same ramp: beat 4 at 2.14359 s, beat 8 at 4.68629 s, beat 12 at 8 s.
		expect(secondsAfterBeats(inTime, 0, 4)).toBeCloseTo(2.14359, 4);
		expect(secondsAtBar(inTime, 3)).toBeCloseTo(4.68629, 4);
		expect(secondsAtBar(inTime, 4)).toBeCloseTo(8, 9);
		expect(secondsAtBar(inTime, 5)).toBeCloseTo(12, 9);
		expect(barAt(inTime, 4.68629)).toEqual({ bar: 3, beat: 1, fraction: 0 });
	});
	test("linear in beats: each beat a little longer than the last, exponential in seconds", () => {
		const inBeats: BarGrid = {
			...inTime,
			tempos: [
				{ start: 0, bpm: 120 },
				{ start: 8, bpm: 60, ramp: "beats" },
			],
		};
		// The beats over the ramp: its length over the log mean of the tempos (8 s at 86.56 bpm).
		expect(beatsBetween(inBeats, 0, 8)).toBeCloseTo((8 * 60) / (60 * Math.log(2)), 9);
		expect(tempoAt(inBeats, 4)).toBeCloseTo(120 * Math.SQRT1_2, 9);
		const b = beatsBetween(inBeats, 1, 5);
		expect(secondsAfterBeats(inBeats, 1, b)).toBeCloseTo(5, 9);
		expect(secondsAfterBeats(inBeats, 5, -b)).toBeCloseTo(1, 9);
		expect(beatsBetween(inBeats, 0, secondsAtBar(inBeats, 3))).toBeCloseTo(8, 9);
	});
	test("a ramp over a span and backwards agree, across its end into the held tempo", () => {
		const b = beatsBetween(inTime, 6, 10);
		expect(b).toBeCloseTo(((75 + 60) / 2) * (2 / 60) + 2, 9);
		expect(secondsAfterBeats(inTime, 6, b)).toBeCloseTo(10, 9);
		expect(secondsAfterBeats(inTime, 10, -b)).toBeCloseTo(6, 9);
		expect(tempoSteadyAcross(inTime, 2, 3)).toBe(false);
		expect(tempoSteadyAcross(inTime, 8, 12)).toBe(true);
		expect(tempoSteadyAcross(inTime, 9, 12)).toBe(true);
	});
	test("a ramp to the same tempo, or to a change at the same second, is a step", () => {
		const flat: BarGrid = {
			...inTime,
			tempos: [
				{ start: 0, bpm: 120 },
				{ start: 8, bpm: 120, ramp: "time" },
			],
		};
		expect(beatsBetween(flat, 0, 8)).toBe(16);
		expect(tempoAt(flat, 4)).toBe(120);
	});
});
