import { describe, expect, test } from "vite-plus/test";
import { keyFromChordsMessage } from "./keyFromChordsMessage";

const FRAME_SEC = 0.5;
const read = (runs: [number, number, string][]) => ({
	version: "test",
	frameSec: FRAME_SEC,
	frames: runs.at(-1)?.[1] ?? 0,
	runs: runs.map(([start, end, label]) => ({ start, end, label, chord: "" })),
});

describe("keyFromChordsMessage", () => {
	test("the song's length, then a line a chord: when it starts, its symbol as barmark spells it, how long it is held", () => {
		expect(
			keyFromChordsMessage(
				read([
					[0, 4, "N"],
					[4, 17, "E"],
					[17, 37, "G#:min7"],
					[37, 140, "A:maj7"],
				]),
			),
		).toBe(
			[
				"The recording is 70.0 seconds long.",
				"0.0 N.C. 2.0",
				"2.0 E 6.5",
				"8.5 G#m7 10.0",
				"18.5 Amaj7 51.5",
				"Name the key or keys.",
			].join("\n"),
		);
	});

	test("neighboring runs of one chord are one line; an unknown chord is ?", () => {
		expect(
			keyFromChordsMessage(
				read([
					[0, 2, "C"],
					[2, 6, "C"],
					[6, 8, "X"],
				]),
			),
		).toBe(
			[
				"The recording is 4.0 seconds long.",
				"0.0 C 3.0",
				"3.0 ? 1.0",
				"Name the key or keys.",
			].join("\n"),
		);
	});
});
