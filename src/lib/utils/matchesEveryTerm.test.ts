import { describe, expect, it } from "vite-plus/test";
import { matchesEveryTerm } from "./matchesEveryTerm";

describe("matchesEveryTerm", () => {
	const parts = ["Mary Shelley", "mary@example.com", null, undefined, "The Monsters"];

	it("matches when every term is somewhere in the parts, whatever the case", () => {
		expect(matchesEveryTerm(parts, ["shelley", "monsters"])).toBe(true);
		expect(matchesEveryTerm(parts, ["example.com"])).toBe(true);
	});

	it("does not match when one term is nowhere", () => {
		expect(matchesEveryTerm(parts, ["shelley", "byron"])).toBe(false);
	});

	it("matches everything with no terms", () => {
		expect(matchesEveryTerm(parts, [])).toBe(true);
	});

	it("does not join two parts into a word neither holds", () => {
		expect(matchesEveryTerm(["ab", "cd"], ["bc"])).toBe(false);
	});
});
