import { describe, expect, test } from "vite-plus/test";
import { stemsLoadedText } from "./stemsLoadedText";

describe("stemsLoadedText", () => {
	test("every stem's audio is in", () => {
		expect(stemsLoadedText(8, 0)).toBe("8 stems loaded");
		expect(stemsLoadedText(1, 0)).toBe("1 stem loaded");
	});
	test("some could not be loaded: how many did, and how many did not", () => {
		expect(stemsLoadedText(8, 2)).toBe("6 of 8 stems loaded; 2 could not be loaded");
		expect(stemsLoadedText(3, 1)).toBe("2 of 3 stems loaded; 1 could not be loaded");
	});
	test("none could be loaded", () => {
		expect(stemsLoadedText(2, 2)).toBe("None of the 2 stems could be loaded");
		expect(stemsLoadedText(1, 1)).toBe("The stem could not be loaded");
	});
});
