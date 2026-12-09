import { describe, expect, test } from "vite-plus/test";
import { barmarkKeyOf } from "./barmarkKeyOf";

describe("barmarkKeyOf", () => {
	test("no key is no key", () => {
		expect(barmarkKeyOf(null)).toBeNull();
	});
	test("a root and a mode as barmark writes a key, the tonic spelled with the fewest accidentals", () => {
		expect(barmarkKeyOf({ root: 0, mode: "major" })).toEqual({ tonic: "C", mode: "major" });
		expect(barmarkKeyOf({ root: 3, mode: "major" })).toEqual({ tonic: "Eb", mode: "major" });
		expect(barmarkKeyOf({ root: 1, mode: "major" })).toEqual({ tonic: "Db", mode: "major" });
		expect(barmarkKeyOf({ root: 1, mode: "minor" })).toEqual({ tonic: "C#", mode: "minor" });
		expect(barmarkKeyOf({ root: 10, mode: "dorian" })).toEqual({ tonic: "Bb", mode: "dorian" });
	});
	test("the piano's scales barmark has no mode for take the one they are built on", () => {
		expect(barmarkKeyOf({ root: 9, mode: "harmonic-minor" })).toEqual({
			tonic: "A",
			mode: "minor",
		});
		expect(barmarkKeyOf({ root: 9, mode: "minor-pentatonic" })).toEqual({
			tonic: "A",
			mode: "minor",
		});
		expect(barmarkKeyOf({ root: 9, mode: "blues" })).toEqual({ tonic: "A", mode: "minor" });
		expect(barmarkKeyOf({ root: 7, mode: "major-pentatonic" })).toEqual({
			tonic: "G",
			mode: "major",
		});
	});
});
