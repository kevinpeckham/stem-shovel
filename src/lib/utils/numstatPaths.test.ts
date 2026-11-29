import { describe, expect, test } from "vite-plus/test";
import { numstatPaths } from "./numstatPaths";

describe("numstatPaths", () => {
	test("each path of `git apply --numstat -z`, sorted and once", () => {
		expect(numstatPaths("3\t1\tsrc/b.ts\x002\t0\tsrc/a.ts\x00")).toEqual(["src/a.ts", "src/b.ts"]);
	});
	test("a rename names both sides", () => {
		expect(numstatPaths("0\t0\t\x00src/old.ts\x00src/new.ts\x001\t1\tsrc/a.ts\x00")).toEqual([
			"src/a.ts",
			"src/new.ts",
			"src/old.ts",
		]);
	});
	test("a binary change (dashes for counts) is still a path", () => {
		expect(numstatPaths("-\t-\tstatic/x.png\x00")).toEqual(["static/x.png"]);
	});
	test("a path with a tab or a newline is kept whole", () => {
		expect(numstatPaths("1\t0\tsrc/we\tird\nname.ts\x00")).toEqual(["src/we\tird\nname.ts"]);
	});
	test("nothing: no paths", () => {
		expect(numstatPaths("")).toEqual([]);
	});
});
