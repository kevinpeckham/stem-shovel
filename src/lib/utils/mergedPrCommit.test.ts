import { describe, expect, test } from "vite-plus/test";
import { mergedPrCommit } from "./mergedPrCommit";

const SHA = "a".repeat(40);
describe("mergedPrCommit", () => {
	test("the merge commit of a merged pull request, from gh's JSON", () => {
		expect(mergedPrCommit(JSON.stringify({ state: "MERGED", mergeCommit: { oid: SHA } }))).toBe(
			SHA,
		);
	});
	test("null for one still open or closed unmerged, with no merge commit, or an answer that is not that JSON", () => {
		expect(mergedPrCommit(JSON.stringify({ state: "OPEN", mergeCommit: null }))).toBeNull();
		expect(
			mergedPrCommit(JSON.stringify({ state: "CLOSED", mergeCommit: { oid: SHA } })),
		).toBeNull();
		expect(mergedPrCommit(JSON.stringify({ state: "MERGED", mergeCommit: null }))).toBeNull();
		expect(mergedPrCommit("no pull requests found")).toBeNull();
		expect(mergedPrCommit("null")).toBeNull();
	});
	test("null for a commit that is not a full hash: it goes into a git command", () => {
		for (const oid of ["abc123", `${SHA} --upload-pack=x`, "--all", `${"g".repeat(40)}`])
			expect(mergedPrCommit(JSON.stringify({ state: "MERGED", mergeCommit: { oid } }))).toBeNull();
	});
});
