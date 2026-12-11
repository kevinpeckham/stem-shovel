import { describe, expect, test } from "vite-plus/test";
import { CIRCLE_OF_FIFTHS, KEY_CENTER_OPTIONS, NOTE_KEYS, NOTE_READOUTS } from "./circleOfFifths";

describe("KEY_CENTER_OPTIONS", () => {
	test("the key centers for a menu, in rising order from C (Kevin), not round the circle", () => {
		expect(KEY_CENTER_OPTIONS.map((o) => o.label)).toEqual([
			"C",
			"D♭",
			"D",
			"E♭",
			"E",
			"F",
			"G♭",
			"G",
			"A♭",
			"A",
			"B♭",
			"B",
		]);
	});
	test("each option's value is still the key's place on the circle, which is what is stored and shared", () => {
		for (const option of KEY_CENTER_OPTIONS)
			expect(CIRCLE_OF_FIFTHS[Number(option.value)]!.major.label).toBe(option.label);
	});
});

describe("NOTE_KEYS: the computer keyboard in notes mode", () => {
	// A key's position is its note's distance clockwise from the key's own note, which is also semitones above it.
	const D = 2;
	const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
	const noteOf = (code: string, keys: (typeof NOTE_KEYS)["arch"]) =>
		NAMES[(D + keys.codes[code]!.position) % 12];

	test("on the arch the number row runs along the notes from the left end to the right (Kevin): in D, 1 is A, 6 is D, - is G", () => {
		const row = [
			"Digit1",
			"Digit2",
			"Digit3",
			"Digit4",
			"Digit5",
			"Digit6",
			"Digit7",
			"Digit8",
			"Digit9",
			"Digit0",
			"Minus",
		];
		expect(row.map((code) => noteOf(code, NOTE_KEYS.arch))).toEqual([
			"A",
			"A♯",
			"B",
			"C",
			"C♯",
			"D",
			"D♯",
			"E",
			"F",
			"F♯",
			"G",
		]);
	});
	test("= is the twelfth note, the one the arch does not draw", () => {
		expect(noteOf("Equal", NOTE_KEYS.arch)).toBe("G♯");
	});
	test("on the circle the row goes round from the key: in D, 1 is D and = is C♯", () => {
		expect(noteOf("Digit1", NOTE_KEYS.circle)).toBe("D");
		expect(noteOf("Digit2", NOTE_KEYS.circle)).toBe("D♯");
		expect(noteOf("Equal", NOTE_KEYS.circle)).toBe("C♯");
	});
	test("the row below plays the same notes an octave lower, key for key: the inner ring, as the row is the minors' in chords (Kevin)", () => {
		expect(NOTE_KEYS.arch.codes.Digit1).toEqual({ position: 7, quality: "major" });
		expect(NOTE_KEYS.arch.codes.KeyQ).toEqual({ position: 7, quality: "minor" });
		expect(NOTE_KEYS.arch.codes.BracketLeft).toEqual({ position: 5, quality: "minor" });
		expect(NOTE_KEYS.circle.codes.KeyQ).toEqual({ position: 0, quality: "minor" });
		expect(NOTE_KEYS.arch.labels[7]).toEqual({ major: "1", minor: "Q" });
	});
	test("the labels on the notes follow: by a note's distance from the key", () => {
		// The key's own note (distance 0) is on 6; seven on (A in D), on 1; five on (G), on -.
		expect(NOTE_KEYS.arch.labels[0]!.major).toBe("6");
		expect(NOTE_KEYS.arch.labels[7]!.major).toBe("1");
		expect(NOTE_KEYS.arch.labels[5]!.major).toBe("-");
		expect(NOTE_KEYS.circle.labels.map((l) => l.major).join("")).toBe("1234567890-=");
	});
});

describe("NOTE_READOUTS: the views of the middle", () => {
	test("in the order the arrows step through them, each with its name in title case (Kevin)", () => {
		expect(NOTE_READOUTS.map((r) => [r.value, r.view])).toEqual([
			["names", "Note Names"],
			["staff", "Staff"],
			["both", "Staff & Names"],
			["guitar", "Guitar Chord"],
			["piano", "Piano Keys"],
			["off", "Name Only"],
		]);
	});
});
