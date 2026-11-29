import * as v from "valibot";

/**
 * What the report triage's read-only agent answers about one bug report
 * (scripts/report-triage.ts; docs/security.md "Report triage"). The JSON
 * schema handed to `claude --json-schema` is
 * src/lib/constants/triageAnswerJsonSchema.ts; this is the check the script
 * runs on what comes back (src/lib/utils/isTriageAnswer.ts).
 */

/** urgent: data loss, security, sign-in or playback broken for many. */
export const TRIAGE_PRIORITIES = ["urgent", "high", "medium", "low"] as const;
/**
 * fix: a real defect with a clear cause and a small, safe fix (patch included);
 * needs-input: real or plausible, but the fix needs a product or design decision, or it cannot be confirmed from the code;
 * no-action: not a defect, already fixed on dev, a duplicate, or not enough to act on.
 */
export const TRIAGE_VERDICTS = ["fix", "needs-input", "no-action"] as const;
export const TRIAGE_CONFIDENCES = ["high", "medium", "low"] as const;

export const TriageAnswerSchema = v.object({
	priority: v.picklist(TRIAGE_PRIORITIES),
	verdict: v.picklist(TRIAGE_VERDICTS),
	confidence: v.picklist(TRIAGE_CONFIDENCES),
	summary: v.string(),
	diagnosis: v.string(),
	risk: v.string(),
	recommendation: v.string(),
	question: v.string(),
	files: v.array(v.string()),
	publicSummary: v.string(),
	patch: v.optional(v.string()),
});
export type TriageAnswer = v.InferOutput<typeof TriageAnswerSchema>;
export type TriagePriority = TriageAnswer["priority"];
export type TriageVerdict = TriageAnswer["verdict"];
export type TriageConfidence = TriageAnswer["confidence"];
