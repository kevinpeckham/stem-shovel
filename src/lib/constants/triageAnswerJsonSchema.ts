import { TRIAGE_CONFIDENCES, TRIAGE_PRIORITIES, TRIAGE_VERDICTS } from "../val/TriageAnswerSchema";

/** The JSON schema the report triage hands `claude --json-schema` (the shape of TriageAnswerSchema). */
export const TRIAGE_ANSWER_JSON_SCHEMA = {
	type: "object",
	additionalProperties: false,
	required: [
		"priority",
		"verdict",
		"confidence",
		"summary",
		"diagnosis",
		"risk",
		"recommendation",
		"question",
		"files",
		"publicSummary",
	],
	properties: {
		priority: {
			type: "string",
			enum: TRIAGE_PRIORITIES,
			description: "urgent: data loss, security, sign-in or playback broken for many.",
		},
		verdict: {
			type: "string",
			enum: TRIAGE_VERDICTS,
			description:
				"fix: a real defect with a clear cause and a small, safe fix (patch included); needs-input: real or plausible but the fix needs a product or design decision, or it cannot be confirmed from the code; no-action: not a defect, already fixed on dev, a duplicate, or not enough to act on.",
		},
		confidence: { type: "string", enum: TRIAGE_CONFIDENCES },
		summary: {
			type: "string",
			maxLength: 70,
			description: "The defect in your own words, one line.",
		},
		diagnosis: { type: "string", description: "What happens and why, from the code." },
		risk: { type: "string", description: "What the fix could break." },
		recommendation: { type: "string", description: "What to change, or why nothing." },
		question: {
			type: "string",
			description: 'The one question for the owner when verdict is needs-input, else "".',
		},
		files: { type: "array", items: { type: "string" }, description: "Paths involved." },
		publicSummary: {
			type: "string",
			description:
				"2 to 6 sentences on the defect and the fix in your own words, for a public pull request: no quotation from the report, no person's name, no account, project or song name, no address from the page URL, no email address.",
		},
		patch: {
			type: "string",
			description:
				"When verdict is fix: a unified diff against HEAD (git diff format, a/ and b/ prefixes, paths relative to the worktree root), with a test where the repo's conventions call for one. Omit otherwise.",
		},
	},
} as const;
