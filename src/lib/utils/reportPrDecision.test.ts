import { describe, expect, test } from "vite-plus/test";
import { reportPrDecision } from "./reportPrDecision";

const fix = { verdict: "fix", priority: "high", confidence: "high" } as const;
const clear = {
	answer: fix,
	noPr: false,
	patch: "diff --git a/src/a.ts b/src/a.ts\n",
	tamper: null,
	branchRefusal: null,
	pathRefusal: null,
	applyRefusal: null,
	privacyRefusal: null,
};

describe("reportPrDecision", () => {
	test("a high-confidence fix with a clean patch opens", () => {
		expect(reportPrDecision(clear)).toEqual({ open: true });
	});
	test("an urgent report opens at medium confidence too", () => {
		expect(
			reportPrDecision({ ...clear, answer: { ...fix, priority: "urgent", confidence: "medium" } }),
		).toEqual({ open: true });
	});
	test("medium confidence below urgent, or low at any priority, does not", () => {
		expect(reportPrDecision({ ...clear, answer: { ...fix, confidence: "medium" } })).toEqual({
			open: false,
			reason: "confidence medium at priority high (high needed, or medium for an urgent report)",
		});
		expect(
			reportPrDecision({ ...clear, answer: { ...fix, priority: "urgent", confidence: "low" } }),
		).toMatchObject({ open: false, reason: expect.stringMatching(/confidence low/) });
	});
	test("--no-pr wins over everything", () => {
		expect(reportPrDecision({ ...clear, noPr: true })).toEqual({
			open: false,
			reason: "--no-pr: diagnose and record only",
		});
	});
	test("only a fix verdict opens", () => {
		expect(reportPrDecision({ ...clear, answer: { ...fix, verdict: "needs-input" } })).toEqual({
			open: false,
			reason: "the verdict is needs-input",
		});
		expect(reportPrDecision({ ...clear, answer: { ...fix, verdict: "no-action" } })).toMatchObject({
			open: false,
		});
	});
	test("a fix without a patch, or with a blank one, does not", () => {
		expect(reportPrDecision({ ...clear, patch: undefined })).toEqual({
			open: false,
			reason: "the fix came without a patch",
		});
		expect(reportPrDecision({ ...clear, patch: " \n" })).toMatchObject({ open: false });
	});
	test("each check's refusal is the reason, in order", () => {
		expect(reportPrDecision({ ...clear, tamper: "the agent changed src/a.ts" })).toEqual({
			open: false,
			reason: "the agent changed src/a.ts",
		});
		expect(
			reportPrDecision({ ...clear, branchRefusal: "b", pathRefusal: "p", applyRefusal: "a" }),
		).toEqual({ open: false, reason: "b" });
		expect(reportPrDecision({ ...clear, pathRefusal: "p", applyRefusal: "a" })).toEqual({
			open: false,
			reason: "p",
		});
		expect(reportPrDecision({ ...clear, applyRefusal: "a", privacyRefusal: "q" })).toEqual({
			open: false,
			reason: "a",
		});
		expect(reportPrDecision({ ...clear, privacyRefusal: "q" })).toEqual({
			open: false,
			reason: "q",
		});
	});
});
