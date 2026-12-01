import * as v from "valibot";
import { isReportId } from "../utils/isReportId";

/** What the report triage may set a bug report to: built, or not to be built. Never back to open. */
export const TRIAGE_CLOSE_STATUSES = ["complete", "closed"] as const;
export type TriageCloseStatus = (typeof TRIAGE_CLOSE_STATUSES)[number];

/**
 * The body of `POST /api/triage/reports` (docs/security.md "Report triage",
 * "Closing a report"): one report by id, to one of the two closed statuses.
 * The only write the triage's token allows.
 */
export const TriageCloseSchema = v.object({
	id: v.pipe(
		v.string(),
		v.check((id: string) => isReportId(id), "Not a report id."),
	),
	status: v.picklist(TRIAGE_CLOSE_STATUSES),
});
export type TriageClose = v.InferOutput<typeof TriageCloseSchema>;
