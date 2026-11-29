import { describe, expect, test } from "vite-plus/test";
import { reportTriageArgs } from "./reportTriageArgs";

describe("reportTriageArgs", () => {
	test("--scan alone: the defaults", () => {
		expect(reportTriageArgs(["--scan", "scan.json"])).toEqual({
			scan: "scan.json",
			max: 5,
			reports: [],
			out: ".report-triage",
			model: "claude-opus-5-5",
			dry: false,
			force: false,
			keep: false,
			noPr: false,
			noEmail: false,
		});
	});
	test("every flag", () => {
		expect(
			reportTriageArgs([
				"--scan",
				"s.json",
				"--max",
				"2",
				"--report",
				"abcdefgh",
				"--report",
				"ijklmnop",
				"--report",
				"abcdefgh",
				"--out",
				"ledger",
				"--model",
				"claude-x",
				"--dry",
				"--force",
				"--keep",
				"--no-pr",
				"--no-email",
			]),
		).toEqual({
			scan: "s.json",
			max: 2,
			reports: ["abcdefgh", "ijklmnop"],
			out: "ledger",
			model: "claude-x",
			dry: true,
			force: true,
			keep: true,
			noPr: true,
			noEmail: true,
		});
	});
	test("--scan is required", () => {
		expect(reportTriageArgs([])).toEqual({
			error: "--scan <scan.json> is required (bun run reports:scan --json …)",
		});
	});
	test("a valued flag without its value, or followed by a flag", () => {
		expect(reportTriageArgs(["--scan"])).toEqual({ error: "--scan wants a value" });
		expect(reportTriageArgs(["--scan", "s", "--max", "--dry"])).toEqual({
			error: "--max wants a value",
		});
	});
	test("--max must be a whole number above 0", () => {
		for (const bad of ["0", "-1", "1.5", "x"])
			expect(reportTriageArgs(["--scan", "s", "--max", bad])).toEqual({
				error: `--max wants a whole number above 0, got ${bad}`,
			});
	});
	test("--report must look like a report id", () => {
		expect(reportTriageArgs(["--scan", "s", "--report", "../etc"])).toEqual({
			error: '--report wants a report id, got "../etc"',
		});
	});
	test("unknown flags and stray words are named", () => {
		expect(reportTriageArgs(["--scan", "s", "--mode", "fix"])).toMatchObject({
			error: expect.stringMatching(/^Unknown flag --mode/),
		});
		expect(reportTriageArgs(["--scan", "s", "extra"])).toEqual({
			error: "Unexpected argument extra",
		});
	});
});
