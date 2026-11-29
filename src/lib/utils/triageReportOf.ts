import type { TriageReport } from "../val/TriageScanSchema";

const str = (v: unknown) => (typeof v === "string" ? v : "");
const ms = (v: unknown) => (v instanceof Date ? v.getTime() : Number(v ?? 0));

/**
 * A `bug_report` row as the report triage reads it (the columns of
 * TRIAGE_REPORTS_SQL, src/lib/constants/triageReportsSql.ts). Each field is
 * picked by name, so nothing about who filed it can pass through, whatever
 * else the row carries (the endpoint, `reports:scan --db`).
 */
export function triageReportOf(row: Record<string, unknown>): TriageReport {
	return {
		id: str(row.id),
		kind: str(row.kind) as TriageReport["kind"],
		status: str(row.status) as TriageReport["status"],
		priority: str(row.priority) || null,
		title: str(row.title),
		body: str(row.body),
		pageUrl: str(row.page_url),
		userAgent: str(row.user_agent),
		flags: str(row.flags),
		response: str(row.response),
		score: Number(row.score ?? 0),
		createdAt: ms(row.created_at),
		approvedAt:
			row.approved_at === null || row.approved_at === undefined ? null : ms(row.approved_at),
	};
}
