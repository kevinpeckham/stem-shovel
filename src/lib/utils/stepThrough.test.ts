import { describe, expect, test } from "vite-plus/test";
import { stepThrough } from "./stepThrough";

describe("stepThrough", () => {
	const views = ["names", "staff", "both"] as const;
	test("the next item, or the one before", () => {
		expect(stepThrough(views, "names", 1)).toBe("staff");
		expect(stepThrough(views, "both", -1)).toBe("staff");
	});
	test("round the ends: past the last is the first, before the first the last", () => {
		expect(stepThrough(views, "both", 1)).toBe("names");
		expect(stepThrough(views, "names", -1)).toBe("both");
	});
	test("from something not in the list, the first", () => {
		expect(stepThrough<string>(views, "elsewhere", 1)).toBe("names");
	});
});
