import { describe, expect, it } from "vite-plus/test";
import { searchTermsOf } from "./searchTermsOf";

describe("searchTermsOf", () => {
	it("splits what was typed into lowercase words", () => {
		expect(searchTermsOf("  Mary  OPEN\tchart ")).toEqual(["mary", "open", "chart"]);
	});

	it("is empty for a blank search", () => {
		expect(searchTermsOf("   ")).toEqual([]);
	});
});
