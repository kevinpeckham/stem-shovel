interface SarifResult {
	ruleId?: string;
	locations?: unknown[];
	[key: string]: unknown;
}
interface SarifRun {
	tool: { driver: { rules?: { id: string }[]; [key: string]: unknown } };
	results?: SarifResult[];
	[key: string]: unknown;
}
interface Sarif {
	runs: SarifRun[];
	[key: string]: unknown;
}
type FoldedRun = SarifRun & { results: SarifResult[] };

/**
 * Fallow's SARIF made fit for GitHub's code scanning (the Fallow workflow,
 * scripts/fold-sarif.ts). Fallow writes a run per analysis and code
 * scanning takes one run a category, so the runs fold into the first:
 * every result, each rule once. And code scanning refuses the whole
 * upload when one result has no file location ("expected at least one
 * location"), which Fallow's clone groups have none of: those are left
 * out, counted by rule in `dropped` so the job's log says what went.
 */
export function foldSarifRuns(sarif: Sarif): {
	sarif: Sarif & { runs: FoldedRun[] };
	dropped: Record<string, number>;
} {
	const dropped: Record<string, number> = {};
	const [first, ...rest] = sarif.runs;
	if (!first) return { sarif: { ...sarif, runs: [] }, dropped };
	const rules = [...(first.tool.driver.rules ?? [])];
	const results: SarifResult[] = [];
	for (const run of [first, ...rest]) {
		for (const rule of run.tool.driver.rules ?? [])
			if (!rules.some((r) => r.id === rule.id)) rules.push(rule);
		for (const result of run.results ?? []) {
			if (result.locations?.length) results.push(result);
			else dropped[result.ruleId ?? "unknown"] = (dropped[result.ruleId ?? "unknown"] ?? 0) + 1;
		}
	}
	const folded = { ...first, tool: { driver: { ...first.tool.driver, rules } }, results };
	return { sarif: { ...sarif, runs: [folded] }, dropped };
}
