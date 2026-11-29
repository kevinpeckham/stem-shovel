import * as v from "valibot";
import { type TriageAnswer, TriageAnswerSchema } from "../val/TriageAnswerSchema";

/** True when the report triage's agent answered in the schema's shape (scripts/report-triage.ts). */
export function isTriageAnswer(x: unknown): x is TriageAnswer {
	return v.is(TriageAnswerSchema, x);
}
