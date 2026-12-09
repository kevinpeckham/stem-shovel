import { describe, expect, test } from "vite-plus/test";
import { findChord } from "./findChord";

const C3 = 48;
/** The large screen's board: C2 to C6. */
const wide = { low: 36, high: 84 };
/** Three octaves from C3. */
const three = { low: 48, high: 84 };

describe("findChord", () => {
	test("a chord's keys from the board's home C up: root position, the root first", () => {
		expect(findChord("Cm7", C3, wide)).toEqual({
			found: {
				name: "Cm7",
				symbol: "Cm7",
				pitches: ["C", "Eb", "G", "Bb"],
				midis: [48, 51, 55, 58],
			},
			hint: null,
		});
		// The root is the first one at or above the home C: G3.
		expect(findChord("G", C3, wide).found?.midis).toEqual([55, 59, 62]);
	});
	test("extensions sit above the octave, where the chord's name puts them", () => {
		// G13: G B D F, then A (the ninth) and E (the thirteenth) an octave up.
		expect(findChord("G13", C3, wide).found?.midis).toEqual([55, 59, 62, 65, 69, 76]);
		expect(findChord("C6/9", C3, wide).found?.midis).toEqual([48, 52, 55, 57, 62]);
	});
	test("reads what a player types: lower case, ♯ and ♭, and the spellings barmark knows", () => {
		expect(findChord("eb", C3, wide).found).toMatchObject({ name: "E♭", midis: [51, 55, 58] });
		expect(findChord(" c♯m7♭5 ", C3, wide).found).toMatchObject({
			name: "C♯m7(♭5)",
			symbol: "C#m7(b5)",
			midis: [49, 52, 55, 59],
		});
		expect(findChord("Cmin7", C3, wide).found?.name).toBe("Cm7");
		expect(findChord("C+", C3, wide).found?.name).toBe("C+");
		expect(findChord("bb", C3, wide).found?.name).toBe("B♭");
	});
	test("a slash chord has its bass under the chord", () => {
		// D over F sharp: the F sharp below the D, then D F♯ A.
		expect(findChord("D/F#", C3, wide).found).toMatchObject({
			name: "D/F♯",
			midis: [42, 50, 54, 57],
		});
	});
	test("stays on the board: a bass that would fall off the bottom takes the chord up an octave", () => {
		expect(findChord("D/F#", C3, three).found?.midis).toEqual([54, 62, 66, 69]);
		// And a chord that would run off the top comes down one, when there is room below.
		expect(findChord("B13", C3, { low: 36, high: 72 }).found?.midis[0]).toBe(47);
	});
	test("nothing typed is nothing, with no complaint", () => {
		expect(findChord("", C3, wide)).toEqual({ found: null, hint: null });
		expect(findChord("   ", C3, wide)).toEqual({ found: null, hint: null });
	});
	test("what is no chord says why, in barmark's words", () => {
		expect(findChord("xyz", C3, wide)).toEqual({
			found: null,
			hint: "A chord starts with a root A–G",
		});
		expect(findChord("CM7", C3, wide).hint).toMatch(/write maj/);
		expect(findChord("H", C3, wide).hint).toMatch(/write B/);
	});
});
