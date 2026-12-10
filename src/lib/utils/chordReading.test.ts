import { describe, expect, test } from "vite-plus/test";
import { chordReading } from "./chordReading";

const C_MAJOR = { root: 0, mode: "major" } as const;

describe("chordReading", () => {
	test("a chord symbol as the piano's screen reads it: the name, its notes, its root and quality", () => {
		expect(chordReading("Cm7/Eb", null)).toEqual({
			name: "Cm7/E♭",
			symbol: "Cm7/Eb",
			pitches: ["C", "Eb", "G", "Bb"],
			root: 0,
			quality: "m7",
			numeral: null,
		});
	});
	test("in a key, the numeral of the chord's root, whatever is in the bass", () => {
		expect(chordReading("Cm7/Eb", C_MAJOR)?.numeral).toBe("i7");
		expect(chordReading("G7/B", C_MAJOR)?.numeral).toBe("V7");
		expect(chordReading("Bm7(b5)", C_MAJOR)?.numeral).toBe("viiø7");
		// A root off the scale has none.
		expect(chordReading("Ebmaj7", C_MAJOR)?.numeral).toBeNull();
	});
	test("what is no chord is nothing", () => {
		expect(chordReading("xyz", C_MAJOR)).toBeNull();
		expect(chordReading("", null)).toBeNull();
	});
});
