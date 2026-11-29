import { describe, expect, test } from "vite-plus/test";
import { TRIAGE_ANSWER_JSON_SCHEMA } from "../constants/triageAnswerJsonSchema";
import { isTriageAnswer } from "./isTriageAnswer";

const answer = {
	priority: "high",
	verdict: "fix",
	confidence: "high",
	summary: "Play ignores a stem that failed to decode",
	diagnosis: "d",
	risk: "r",
	recommendation: "rec",
	question: "",
	files: ["src/a.ts"],
	publicSummary: "p",
	patch: "diff --git a/src/a.ts b/src/a.ts\n",
};

describe("isTriageAnswer", () => {
	test("an answer of the schema's shape passes, with or without a patch", () => {
		expect(isTriageAnswer(answer)).toBe(true);
		const { patch: _patch, ...noPatch } = answer;
		expect(isTriageAnswer(noPatch)).toBe(true);
	});
	test("an unknown priority, verdict or confidence fails", () => {
		expect(isTriageAnswer({ ...answer, priority: "critical" })).toBe(false);
		expect(isTriageAnswer({ ...answer, verdict: "applied" })).toBe(false);
		expect(isTriageAnswer({ ...answer, confidence: "certain" })).toBe(false);
	});
	test("a missing or mistyped field fails", () => {
		const { question: _q, ...noQuestion } = answer;
		expect(isTriageAnswer(noQuestion)).toBe(false);
		expect(isTriageAnswer({ ...answer, files: "src/a.ts" })).toBe(false);
		expect(isTriageAnswer({ ...answer, patch: 1 })).toBe(false);
		expect(isTriageAnswer(null)).toBe(false);
		expect(isTriageAnswer("{}")).toBe(false);
	});
	test("the JSON schema handed to claude requires what the guard checks", () => {
		const required = new Set(TRIAGE_ANSWER_JSON_SCHEMA.required);
		for (const key of Object.keys(answer))
			if (key !== "patch") expect(required.has(key as never), key).toBe(true);
		expect(Object.keys(TRIAGE_ANSWER_JSON_SCHEMA.properties).sort()).toEqual(
			Object.keys(answer).sort(),
		);
	});
});
