import { describe, expect, it } from "vite-plus/test";
import { offBarLine } from "./offBarLine";

describe("offBarLine", () => {
	it("counts the rows off their bar lines", () => {
		expect(offBarLine(4, "start")).toBe("4 starts sit a fraction of a beat off their bar lines.");
	});
	it("says one in the singular", () => {
		expect(offBarLine(1, "key change")).toBe(
			"1 key change sits a fraction of a beat off its bar line.",
		);
	});
});
