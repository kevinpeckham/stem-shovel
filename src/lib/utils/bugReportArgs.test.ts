import { describe, expect, test } from "vite-plus/test";
import { bugReportArgs } from "./bugReportArgs";

describe("bugReportArgs", () => {
	test("no arguments: the open bug reports, without reporters", () => {
		expect(bugReportArgs([])).toEqual({
			kind: "bug",
			all: false,
			approved: false,
			who: false,
			jsonFile: null,
		});
	});

	test("each flag sets its option, in any order", () => {
		expect(bugReportArgs(["--who", "--features", "--approved", "--all"])).toEqual({
			kind: "feature",
			all: true,
			approved: true,
			who: true,
			jsonFile: null,
		});
	});

	test("--json takes the file name after it", () => {
		expect(bugReportArgs(["--json", "out.json", "--all"])).toMatchObject({
			jsonFile: "out.json",
			all: true,
		});
	});

	test("an unknown argument is an error that names it, wherever it stands", () => {
		expect(bugReportArgs(["--nope"])).toEqual({ error: "unknown argument: --nope" });
		expect(bugReportArgs(["--all", "stray", "--verbose"])).toEqual({
			error: "unknown argument: stray --verbose",
		});
	});

	test("--json with no file name, or with a flag where the name should be, is an error", () => {
		expect(bugReportArgs(["--json"])).toEqual({ error: "--json needs a file name" });
		expect(bugReportArgs(["--json", "--all"])).toEqual({ error: "--json needs a file name" });
	});
});
