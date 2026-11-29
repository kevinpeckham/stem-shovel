import * as v from "valibot";
import { isReportId } from "../utils/isReportId";
import { BUG_STATUSES, REPORT_KINDS } from "./BugReportSchema";

/**
 * One user-filed report as the report triage reads it (`GET
 * /api/triage/reports`, `bun run reports:scan`; docs/security.md "Report
 * triage"): what the form captured and what the admin set, never who filed
 * it (no user id, name or address). Times are milliseconds. Unknown keys are
 * dropped by the parse, so a field added to the response never reaches the
 * triage unseen.
 */
export const TriageReportSchema = v.object({
	id: v.pipe(
		v.string(),
		v.check((id: string) => isReportId(id), "Not a report id."),
	),
	kind: v.picklist(REPORT_KINDS),
	status: v.picklist(BUG_STATUSES),
	priority: v.nullable(v.string()),
	title: v.string(),
	body: v.string(),
	pageUrl: v.string(),
	userAgent: v.string(),
	flags: v.string(),
	response: v.string(),
	score: v.number(),
	createdAt: v.number(),
	approvedAt: v.nullable(v.number()),
});
export type TriageReport = v.InferOutput<typeof TriageReportSchema>;

/** What the endpoint answers: the open bug reports and the open approved feature requests, newest first. */
export const TriageScanSchema = v.object({
	generatedAt: v.number(),
	bugs: v.array(TriageReportSchema),
	features: v.array(TriageReportSchema),
});
export type TriageScan = v.InferOutput<typeof TriageScanSchema>;

/** What `bun run reports:scan --json` writes: the scan and where it came from (an origin, or `db:<host>`). */
export const TriageScanFileSchema = v.object({
	source: v.string(),
	...TriageScanSchema.entries,
});
export type TriageScanFile = v.InferOutput<typeof TriageScanFileSchema>;
