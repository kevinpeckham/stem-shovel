import { describe, expect, test } from "vite-plus/test";
import { reportScanArgs } from "./reportScanArgs";

describe("reportScanArgs", () => {
	test("no arguments: from the endpoint, printed only", () => {
		expect(reportScanArgs([])).toEqual({ db: false, jsonFile: null });
	});
	test("--db reads the database; --json names the file", () => {
		expect(reportScanArgs(["--db", "--json", "scan.json"])).toEqual({
			db: true,
			jsonFile: "scan.json",
		});
	});
	test("--json without a file, or followed by a flag, is an error", () => {
		expect(reportScanArgs(["--json"])).toEqual({ error: "--json needs a file name" });
		expect(reportScanArgs(["--json", "--db"])).toEqual({ error: "--json needs a file name" });
	});
	test("anything else is an error naming it", () => {
		expect(reportScanArgs(["--who", "x"])).toEqual({ error: "unknown argument: --who x" });
	});
});
