import type { TriageScan } from "../val/TriageScanSchema";
import { triageReportOf } from "./triageReportOf";

/**
 * The report triage's scan from `bug_report` rows: the open bug reports and
 * the open feature requests a system admin approved, each newest first.
 * Filters again what TRIAGE_REPORTS_SQL selects, so a broader query can never
 * widen what the endpoint answers.
 */
export function triageScanOf(rows: Record<string, unknown>[], generatedAt: number): TriageScan {
	const reports = rows.map(triageReportOf).sort((a, b) => b.createdAt - a.createdAt);
	return {
		generatedAt,
		bugs: reports.filter((r) => r.kind === "bug" && r.status === "open"),
		features: reports.filter(
			(r) => r.kind === "feature" && r.status === "open" && r.approvedAt !== null,
		),
	};
}
