import { describe, expect, test } from "vite-plus/test";
import { foldSarifRuns } from "./foldSarifRuns";

const at = (uri: string) => [{ physicalLocation: { artifactLocation: { uri } } }];
type Result = { ruleId?: string; locations?: unknown[]; [key: string]: unknown };
const run = (rules: string[], results: Result[]) => ({
	tool: { driver: { name: "fallow", rules: rules.map((id) => ({ id })) } },
	results,
});

describe("foldSarifRuns", () => {
	test("Fallow's run per analysis becomes one run: every located result, each rule once", () => {
		const sarif = {
			version: "2.1.0",
			runs: [
				run(["fallow/unused-export"], [{ ruleId: "fallow/unused-export", locations: at("a.ts") }]),
				run(
					["fallow/high-complexity", "fallow/unused-export"],
					[{ ruleId: "fallow/high-complexity", locations: at("b.ts") }],
				),
			],
		};
		const folded = foldSarifRuns(sarif);
		expect(folded.sarif.version).toBe("2.1.0");
		expect(folded.sarif.runs).toHaveLength(1);
		expect(folded.sarif.runs[0]!.results.map((r) => r.ruleId)).toEqual([
			"fallow/unused-export",
			"fallow/high-complexity",
		]);
		expect(folded.sarif.runs[0]!.tool.driver.rules).toEqual([
			{ id: "fallow/unused-export" },
			{ id: "fallow/high-complexity" },
		]);
		expect(folded.dropped).toEqual({});
	});

	test("a result with no file location is left out and counted by rule: code scanning refuses the whole upload over one", () => {
		// Fallow 3.43.1 writes its clone groups with a message and nothing else (PR #24's failed check, 2026-11-29).
		const sarif = {
			runs: [
				run(["fallow/unused-export"], [{ ruleId: "fallow/unused-export", locations: at("a.ts") }]),
				run(
					["fallow/code-duplication"],
					[
						{ ruleId: "fallow/code-duplication", message: { text: "Clone group 1" } },
						{
							ruleId: "fallow/code-duplication",
							message: { text: "Clone group 2" },
							locations: [],
						},
					],
				),
			],
		};
		const folded = foldSarifRuns(sarif);
		expect(folded.sarif.runs[0]!.results).toEqual([
			{ ruleId: "fallow/unused-export", locations: at("a.ts") },
		]);
		expect(folded.dropped).toEqual({ "fallow/code-duplication": 2 });
	});

	test("a first run with no results or rules of its own still takes the others'", () => {
		const sarif = {
			runs: [
				{ tool: { driver: { name: "fallow" } } },
				run(
					["fallow/high-complexity"],
					[{ ruleId: "fallow/high-complexity", locations: at("b.ts") }],
				),
			],
		};
		const folded = foldSarifRuns(sarif);
		expect(folded.sarif.runs[0]!.results).toHaveLength(1);
		expect(folded.sarif.runs[0]!.tool.driver.rules).toEqual([{ id: "fallow/high-complexity" }]);
	});

	test("no runs at all: nothing to fold", () => {
		expect(foldSarifRuns({ runs: [] })).toEqual({ sarif: { runs: [] }, dropped: {} });
	});
});
