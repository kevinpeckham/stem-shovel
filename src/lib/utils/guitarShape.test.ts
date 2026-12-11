import { describe, expect, test } from "vite-plus/test";
import { guitarShape } from "./guitarShape";

describe("guitarShape", () => {
	test("a chord's name as the app shows it gives a guitar fingering, low string first", () => {
		expect(guitarShape("C")?.frets).toEqual([-1, 3, 2, 0, 1, 0]);
		expect(guitarShape("Am")?.frets).toEqual([-1, 0, 2, 2, 1, 0]);
		expect(guitarShape("G7")?.frets).toEqual([3, 2, 0, 0, 0, 1]);
	});
	test("reads the app's own marks: ♯ and ♭, ° for diminished, a slash for the bass", () => {
		expect(guitarShape("F♯m")?.frets).toEqual([2, 4, 4, 2, 2, 2]);
		expect(guitarShape("B°")?.frets).toEqual([-1, 2, 3, 4, 3, -1]);
		// C over E: the open low E under the C shape.
		expect(guitarShape("C/E")?.frets).toEqual([0, 3, 2, 0, 1, 0]);
	});
	test("a shape up the neck says where it starts, and a barre where it lies", () => {
		expect(guitarShape("C♯m7")).toEqual({
			frets: [-1, 4, 6, 4, 5, 4],
			base: 4,
			barre: { fret: 4, from: 1, to: 5 },
		});
	});
	test("what is not one chord's name has no shape", () => {
		expect(guitarShape("")).toBeNull();
		expect(guitarShape("C + G")).toBeNull();
		expect(guitarShape("Octave 4")).toBeNull();
		expect(guitarShape("Next: Am")).toBeNull();
	});
});
