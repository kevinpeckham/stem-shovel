/**
 * A report's id as the report triage accepts it before putting it in a
 * branch name, a file name or a command's arguments: a nanoid's alphabet,
 * starting with a letter or digit (so never read as a flag), 8 to 64
 * characters (scripts/report-triage.ts, docs/security.md "Report triage").
 */
export function isReportId(id: unknown): id is string {
	return typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$/.test(id);
}
