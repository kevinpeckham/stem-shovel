import { KEY_SURE } from "barmark";
import { describe, expect, test } from "vite-plus/test";
import { CHORDS_KEY_SURE } from "#lib/constants/chordsKey.js";
import type { ChordminiRuns } from "./chordminiRuns";
import { keyFromChords } from "./keyFromChords";

const FRAME_SEC = 2048 / 22050;
/** The model's runs for chords held in turn: [label, seconds] pairs, repeated `times`. */
function runs(chords: [string, number][], times = 1): ChordminiRuns {
	const out: ChordminiRuns["runs"] = [];
	let at = 0;
	for (let n = 0; n < times; n++)
		for (const [label, seconds] of chords) {
			const frames = Math.round(seconds / FRAME_SEC);
			out.push({ start: at, end: at + frames, label, chord: label });
			at += frames;
		}
	return { version: "test", frameSec: FRAME_SEC, frames: at, runs: out };
}
/** One read after another, as one song. */
function joined(...parts: ChordminiRuns[]): ChordminiRuns {
	const out: ChordminiRuns["runs"] = [];
	let at = 0;
	for (const part of parts) {
		for (const r of part.runs) out.push({ ...r, start: r.start + at, end: r.end + at });
		at += part.frames;
	}
	return { version: "test", frameSec: FRAME_SEC, frames: at, runs: out };
}
const keysOf = (read: ChordminiRuns) => keyFromChords(read).keys;

describe("keyFromChords", () => {
	test("a song on I, V and IV with verses on iii and ii is in I's key, though V's root is in most of its chords", () => {
		// The reporter's song (2026-11-30): E, B and A in the chorus, G#m and F#m in the verse; the stems' profile read B major.
		const chorus: [string, number][] = [
			["E", 6.5],
			["B", 9.8],
			["A", 9.8],
		];
		const verse: [string, number][] = [
			["G#:min", 6.5],
			["F#:min", 6.5],
		];
		const read = keyFromChords(joined(runs(chorus, 4), runs(verse, 4), runs(chorus, 4)));
		expect(read.keys).toEqual([{ start: 0, value: "E major" }]);
		// Its relative, C# minor, holds every one of these chords too: E leads it by half the time spent on the E chord (a fifth of the song).
		expect(read.margin).toBeCloseTo(0.1, 2);
	});

	test("a minor key by its tonic chord, with the major chords its scale holds", () => {
		expect(
			keysOf(
				runs(
					[
						["E:min", 8],
						["A:min", 4],
						["D", 2],
						["E:min", 4],
					],
					8,
				),
			),
		).toEqual([{ start: 0, value: "E minor" }]);
	});

	test("a minor key takes its major V", () => {
		expect(
			keysOf(
				runs(
					[
						["A:min", 6],
						["D:min", 4],
						["E", 4],
					],
					8,
				),
			),
		).toEqual([{ start: 0, value: "A minor" }]);
	});

	test("a song that moves up a tone and stays there has both keys, each from where it begins", () => {
		const inA = runs(
			[
				["A", 4],
				["E", 2],
				["D", 2],
				["A", 2],
			],
			10,
		);
		const inB = runs(
			[
				["B", 4],
				["F#", 2],
				["E", 2],
				["B", 2],
			],
			6,
		);
		expect(keysOf(joined(inA, inB))).toEqual([
			{ start: 0, value: "A major" },
			{ start: 100, value: "B major" },
		]);
	});

	test("a stretch that sits on one chord of the key is not a change of key", () => {
		const song = joined(
			runs(
				[
					["E", 5],
					["A", 5],
				],
				4,
			),
			runs([["B", 20]]),
			runs(
				[
					["E", 5],
					["A", 5],
				],
				4,
			),
		);
		expect(keysOf(song)).toEqual([{ start: 0, value: "E major" }]);
	});

	test("sevenths and sixths count by their triad: a blues on three dominant sevenths is in its I", () => {
		expect(
			keysOf(
				runs(
					[
						["A:7", 8],
						["D:7", 4],
						["A:7", 4],
						["E:7", 2],
						["D:maj6", 2],
						["A:7", 4],
					],
					5,
				),
			),
		).toEqual([{ start: 0, value: "A major" }]);
	});

	test("flats in the model's labels, and the key named as the stems' detector names it", () => {
		expect(
			keysOf(
				runs(
					[
						["Bb", 4],
						["Eb", 4],
						["F:sus4", 4],
						["Bb", 4],
					],
					5,
				),
			),
		).toEqual([{ start: 0, value: "B♭ major" }]);
	});

	test("a key barmark spells another way keeps the detector's name: D♭ major is C♯ major here, G♯ minor is A♭ minor", () => {
		expect(
			keysOf(
				runs(
					[
						["Db", 4],
						["Gb", 2],
						["Ab", 2],
						["Db", 4],
					],
					4,
				),
			),
		).toEqual([{ start: 0, value: "C♯ major" }]);
		expect(
			keysOf(
				runs(
					[
						["G#:min", 4],
						["C#:min", 2],
						["D#:7", 2],
						["G#:min", 4],
					],
					4,
				),
			),
		).toEqual([{ start: 0, value: "A♭ minor" }]);
	});
	test("the margin the rule is trusted from is the one barmark measured it at", () => {
		expect(CHORDS_KEY_SURE).toBe(KEY_SURE);
	});

	test("I and vi held as long as each other: a key and its relative stand level, and the margin says so", () => {
		const read = keyFromChords(
			runs(
				[
					["C", 2],
					["F", 2],
					["G", 2],
					["A:min", 2],
				],
				15,
			),
		);
		expect(["C major", "A minor"]).toContain(read.keys[0]?.value);
		expect(read.keys).toHaveLength(1);
		expect(read.margin).toBeLessThan(0.1);
	});

	test("no chord and unknown runs say nothing: a read with no chords has no key", () => {
		expect(
			keyFromChords(
				runs([
					["N", 20],
					["X", 5],
				]),
			),
		).toEqual({ keys: [], margin: 0 });
		expect(keyFromChords({ version: "test", frameSec: FRAME_SEC, frames: 0, runs: [] })).toEqual({
			keys: [],
			margin: 0,
		});
	});

	test("silence between the chords does not weaken the read", () => {
		const read = keyFromChords(
			runs(
				[
					["G", 4],
					["N", 12],
					["C", 2],
					["D", 2],
				],
				6,
			),
		);
		expect(read.keys).toEqual([{ start: 0, value: "G major" }]);
		expect(read.margin).toBeGreaterThan(0.1);
	});
});
