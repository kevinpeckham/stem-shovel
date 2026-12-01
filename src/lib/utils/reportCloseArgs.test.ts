import { describe, expect, test } from "vite-plus/test";
import { reportCloseArgs } from "./reportCloseArgs";

describe("reportCloseArgs", () => {
	test("report ids, complete unless told closed, and a dry run", () => {
		expect(reportCloseArgs(["bugAAAA001", "bugBBBB002"])).toEqual({
			ids: ["bugAAAA001", "bugBBBB002"],
			status: "complete",
			dry: false,
		});
		expect(reportCloseArgs(["--status", "closed", "bugAAAA001", "--dry"])).toEqual({
			ids: ["bugAAAA001"],
			status: "closed",
			dry: true,
		});
		// The same id twice is one close.
		expect(reportCloseArgs(["bugAAAA001", "bugAAAA001"])).toMatchObject({ ids: ["bugAAAA001"] });
	});
	test("what is wrong is said: no id, a thing that is not an id, a status it cannot set, an unknown flag", () => {
		expect(reportCloseArgs([])).toHaveProperty("error");
		expect(reportCloseArgs(["--dry"])).toHaveProperty("error");
		expect(reportCloseArgs(["short"])).toHaveProperty("error");
		expect(reportCloseArgs(["bugAAAA001", "--status", "open"])).toHaveProperty("error");
		expect(reportCloseArgs(["bugAAAA001", "--status"])).toHaveProperty("error");
		expect(reportCloseArgs(["bugAAAA001", "--force"])).toHaveProperty("error");
	});
});
