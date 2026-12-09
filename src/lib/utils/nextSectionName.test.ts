import { describe, expect, test } from "vite-plus/test";
import { nextSectionName } from "./nextSectionName";

describe("nextSectionName", () => {
	test("a song's first section is its Intro", () => {
		expect(nextSectionName([])).toBe("Intro");
	});
	test("the rows after it are numbered by their place: Section 2, Section 3", () => {
		expect(nextSectionName(["Intro"])).toBe("Section 2");
		expect(nextSectionName(["Intro", "Verse"])).toBe("Section 3");
		expect(nextSectionName(["Verse"])).toBe("Section 2");
	});
	test("a number already taken is passed over, whatever its case or spacing", () => {
		expect(nextSectionName(["Intro", "Section 2"])).toBe("Section 3");
		expect(nextSectionName(["Section 2"])).toBe("Section 3");
		expect(nextSectionName(["Intro", " section 3 ", "Verse"])).toBe("Section 4");
	});
	test("rows left without a name still count for the place", () => {
		expect(nextSectionName(["", ""])).toBe("Section 3");
	});
});
