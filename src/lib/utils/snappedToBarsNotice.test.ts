import { describe, expect, it } from "vite-plus/test";
import { snappedToBarsNotice } from "./snappedToBarsNotice";

describe("snappedToBarsNotice", () => {
	it("says how many moved and which button keeps them", () => {
		expect(snappedToBarsNotice(4, "start", "Save sections")).toBe(
			"4 starts moved onto their bar lines. Save sections to keep them.",
		);
	});
	it("says one in the singular", () => {
		expect(snappedToBarsNotice(1, "key change", "Save changes")).toBe(
			"1 key change moved onto its bar line. Save changes to keep it.",
		);
	});
});
