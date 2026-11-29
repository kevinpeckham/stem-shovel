import type { TriageAnswer } from "../val/TriageAnswerSchema";

export type ReportPrDecision = { open: true } | { open: false; reason: string };

/**
 * Whether the report triage opens a draft pull request for one answer, or
 * why not (docs/security.md "Report triage"). The script decides, never the
 * agent: only when --no-pr is off, the verdict is fix, a patch came with it,
 * confidence is high (or medium for an urgent report), and every check the
 * script ran itself passed: the worktree was left as it was (`tamper`), the
 * branch is free, the patch's paths pass the path rule, `git apply --check`
 * succeeds and the text passes the privacy check. The first failure is the
 * reason recorded.
 */
export function reportPrDecision(input: {
	answer: Pick<TriageAnswer, "verdict" | "priority" | "confidence">;
	noPr: boolean;
	patch: string | undefined;
	tamper: string | null;
	branchRefusal: string | null;
	pathRefusal: string | null;
	applyRefusal: string | null;
	privacyRefusal: string | null;
}): ReportPrDecision {
	const { answer } = input;
	const no = (reason: string): ReportPrDecision => ({ open: false, reason });
	if (input.noPr) return no("--no-pr: diagnose and record only");
	if (answer.verdict !== "fix") return no(`the verdict is ${answer.verdict}`);
	if (!input.patch?.trim()) return no("the fix came without a patch");
	const confident =
		answer.confidence === "high" ||
		(answer.priority === "urgent" && answer.confidence === "medium");
	if (!confident)
		return no(
			`confidence ${answer.confidence} at priority ${answer.priority} (high needed, or medium for an urgent report)`,
		);
	for (const refusal of [
		input.tamper,
		input.branchRefusal,
		input.pathRefusal,
		input.applyRefusal,
		input.privacyRefusal,
	])
		if (refusal) return no(refusal);
	return { open: true };
}
