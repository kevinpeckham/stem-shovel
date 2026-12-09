import { describe, expect, test } from "vite-plus/test";
import { pitchNameInKey } from "./pitchNameInKey";

describe("pitchNameInKey", () => {
	test("black keys take the key's side: flats in a flat key, sharps in a sharp one", () => {
		expect(pitchNameInKey(3, { tonic: "Eb", mode: "major" })).toBe("Eb");
		expect(pitchNameInKey(1, { tonic: "F", mode: "major" })).toBe("Db");
		expect(pitchNameInKey(1, { tonic: "E", mode: "major" })).toBe("C#");
		expect(pitchNameInKey(10, { tonic: "C", mode: "minor" })).toBe("Bb");
	});
	test("without a key, the usual names", () => {
		expect([1, 3, 6, 8, 10].map((pc) => pitchNameInKey(pc, null))).toEqual([
			"C#",
			"Eb",
			"F#",
			"Ab",
			"Bb",
		]);
	});
	test("a white key keeps another letter only where the key's own scale writes it so", () => {
		// C flat is the fourth of G flat major; E natural in E flat major is outside the scale and stays E.
		expect(pitchNameInKey(11, { tonic: "Gb", mode: "major" })).toBe("Cb");
		expect(pitchNameInKey(4, { tonic: "Eb", mode: "major" })).toBe("E");
		expect(pitchNameInKey(5, { tonic: "F#", mode: "major" })).toBe("E#");
		expect(pitchNameInKey(0, { tonic: "E", mode: "major" })).toBe("C");
	});
	test("any pitch class, however far from 0 to 11", () => {
		expect(pitchNameInKey(12, null)).toBe("C");
		expect(pitchNameInKey(-1, null)).toBe("B");
	});
});
