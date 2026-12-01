/**
 * The merge commit of a merged pull request, from `gh pr view <pr> --json
 * state,mergeCommit`; null when it is not merged or the answer is anything
 * else. Only a full 40-character hash is returned, since the report triage
 * hands it to `git merge-base --is-ancestor` to learn whether the fix is on
 * production (scripts/report-triage.ts, docs/security.md "Closing a report").
 */
export function mergedPrCommit(ghJson: string): string | null {
	let parsed: unknown;
	try {
		parsed = JSON.parse(ghJson);
	} catch {
		return null;
	}
	if (typeof parsed !== "object" || parsed === null) return null;
	const { state, mergeCommit } = parsed as {
		state?: unknown;
		mergeCommit?: { oid?: unknown } | null;
	};
	const oid = mergeCommit?.oid;
	return state === "MERGED" && typeof oid === "string" && /^[0-9a-f]{40}$/.test(oid) ? oid : null;
}
