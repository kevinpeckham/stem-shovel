import { describe, expect, test } from "vite-plus/test";
import { keySetOf } from "./keySetOf";

describe("keySetOf", () => {
	test("the key rows among a song's saved changes, in order, with what read them", () => {
		expect(
			keySetOf("stems", [
				{ kind: "tempo", start: 0, value: "110" },
				{ kind: "key", start: 100, value: "G#m" },
				{ kind: "key", start: 0, value: "B" },
				{ kind: "meter", start: 0, value: "3/4" },
			]),
		).toEqual({
			source: "stems",
			keys: [
				{ start: 0, value: "B" },
				{ start: 100, value: "G#m" },
			],
		});
	});
	test("a detection that heard no key set none, which a later read may fill", () => {
		expect(keySetOf("stems", [{ kind: "tempo", start: 0, value: "110" }])).toEqual({
			source: "stems",
			keys: [],
		});
	});
});
