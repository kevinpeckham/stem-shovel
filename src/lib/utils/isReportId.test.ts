import { describe, expect, test } from "vite-plus/test";
import { isReportId } from "./isReportId";

describe("isReportId", () => {
	test("a nanoid passes", () => {
		expect(isReportId("V1StGXR8_Z5jdHi6B-myT")).toBe(true);
		expect(isReportId("abcdefgh")).toBe(true);
	});
	test("anything that could be read as a flag, a path or a ref does not", () => {
		for (const bad of [
			"-rf",
			"--output=x1234",
			"_leading123",
			"../../etc",
			"a/b12345678",
			"has space12",
			"dot.dot.dot.",
			"semi;colon12",
			"new\nline1234",
			"short",
			"",
			"x".repeat(65),
		])
			expect(isReportId(bad), JSON.stringify(bad)).toBe(false);
	});
	test("only strings", () => {
		expect(isReportId(12345678)).toBe(false);
		expect(isReportId(null)).toBe(false);
	});
});
