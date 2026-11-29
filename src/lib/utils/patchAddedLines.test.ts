import { describe, expect, test } from "vite-plus/test";
import { patchAddedLines } from "./patchAddedLines";

describe("patchAddedLines", () => {
	test("the lines a unified diff adds, without the + and never the file headers", () => {
		const patch = [
			"diff --git a/src/a.ts b/src/a.ts",
			"--- a/src/a.ts",
			"+++ b/src/a.ts",
			"@@ -1,2 +1,3 @@",
			" kept",
			"-removed",
			"+added one",
			"+",
			"++plus at the start",
			"",
		].join("\n");
		expect(patchAddedLines(patch)).toEqual(["added one", "", "+plus at the start"]);
	});
	test("an added line that begins `++ ` is not mistaken for a header", () => {
		expect(patchAddedLines("@@ -1 +1,2 @@\n x\n+++ counter\n")).toEqual(["++ counter"]);
	});
	test("CRLF line ends are read as line ends", () => {
		expect(patchAddedLines("@@ -0,0 +1 @@\r\n+x\r\n")).toEqual(["x"]);
	});
	test("no patch: nothing", () => {
		expect(patchAddedLines("")).toEqual([]);
	});
});
