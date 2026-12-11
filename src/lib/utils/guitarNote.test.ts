import { describe, expect, test } from "vite-plus/test";
import { guitarNote } from "./guitarNote";

const X = -1;

describe("guitarNote", () => {
	test("a note in the open position: the one string that plays it nearest the nut, the others not played", () => {
		// Middle C: the B string's first fret.
		expect(guitarNote(60)).toEqual({ frets: [X, X, X, X, 1, X], base: 1 });
		// The G under the low strings' reach: the low E's third fret.
		expect(guitarNote(43)).toEqual({ frets: [3, X, X, X, X, X], base: 1 });
		// The A string's fourth fret, not the D string's own C♯ an octave up.
		expect(guitarNote(49)).toEqual({ frets: [X, 4, X, X, X, X], base: 1 });
	});
	test("an open string's own note is the string open", () => {
		expect(guitarNote(40)).toEqual({ frets: [0, X, X, X, X, X], base: 1 });
		expect(guitarNote(55)).toEqual({ frets: [X, X, X, 0, X, X], base: 1 });
		expect(guitarNote(64)).toEqual({ frets: [X, X, X, X, X, 0], base: 1 });
	});
	test("above the open position the note goes up the top string, its fret the first one drawn", () => {
		expect(guitarNote(68)).toEqual({ frets: [X, X, X, X, X, 4], base: 1 });
		expect(guitarNote(69)).toEqual({ frets: [X, X, X, X, X, 5], base: 5 });
		expect(guitarNote(88)).toEqual({ frets: [X, X, X, X, X, 24], base: 24 });
	});
	test("off the guitar (under the low E, over the top string's twenty-fourth fret): nothing", () => {
		expect(guitarNote(39)).toBeNull();
		expect(guitarNote(89)).toBeNull();
	});
});
