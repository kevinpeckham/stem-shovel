import { describe, expect, it } from "vite-plus/test";
import { writtenBarsOf } from "./writtenBarsOf";

describe("writtenBarsOf", () => {
	it("numbers a plain chart's bars in order", () => {
		expect(writtenBarsOf("| C | G | Am | F |")).toEqual([1, 2, 3, 4]);
	});

	it("a pickup is bar 0, the first full bar 1 (barmark 0.22, grammar 2.4)", () => {
		expect(writtenBarsOf("time: 4/4\n| [1/4] D |\n| G | A | D |")).toEqual([0, 1, 2, 3]);
		// A repeat that plays the pickup again shows 0 again.
		expect(writtenBarsOf("|: [1/4] D | G :|\n| A |")).toEqual([0, 1, 0, 1, 2]);
	});
	it("plays a repeat's bars again under their written numbers", () => {
		expect(writtenBarsOf("|: C | G :|\n| Am |")).toEqual([1, 2, 1, 2, 3]);
	});

	it("a section played again by its heading alone goes on from the count, as the grid numbers it (render 0.23, issue #27)", () => {
		const chart =
			"## Verse\n| C | F |\n\n## Chorus\n| G | C |\n\n## Verse\n\n## Chorus\n\n## Outro\n| Am | G |\n";
		expect(writtenBarsOf(chart)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
	});
	it("a repeat inside a replayed section still shows its bars' numbers again, from where the replay stands on the page", () => {
		const chart =
			"## Intro\n| C |\n\n## Verse\n|: C | F :|\n\n## Chorus x2\n| G | C |\n\n## Verse\n\n## Bridge\n| Dm | G |\n\n## Chorus\n";
		expect(writtenBarsOf(chart)).toEqual([1, 2, 3, 2, 3, 4, 5, 4, 5, 6, 7, 6, 7, 8, 9, 10, 11]);
	});

	it("is null for a chart that plays no bar", () => {
		expect(writtenBarsOf("")).toBeNull();
	});
});
