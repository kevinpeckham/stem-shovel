import { describe, expect, test } from "vite-plus/test";
import { noteOffsetFromKey } from "./noteOffsetFromKey";

describe("noteOffsetFromKey", () => {
	test("on the arch the notes rise from its left end to its right: five semitones under the key's note up to five over", () => {
		// The arch's wedges from the left end to the right, by distance clockwise from the key.
		const along = [7, 8, 9, 10, 11, 0, 1, 2, 3, 4, 5];
		expect(along.map((position) => noteOffsetFromKey(position, "arch"))).toEqual([
			-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5,
		]);
	});
	test("the note the arch leaves out, the tritone, is the next one up", () => {
		expect(noteOffsetFromKey(6, "arch")).toBe(6);
	});
	test("on the circle the notes rise clockwise from the key's own, all the way round", () => {
		expect([0, 1, 5, 6, 7, 11].map((position) => noteOffsetFromKey(position, "circle"))).toEqual([
			0, 1, 5, 6, 7, 11,
		]);
	});
});
