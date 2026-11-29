import { describe, expect, test } from "vite-plus/test";
import vercel from "../vercel.json" with { type: "json" };

/**
 * The report triage's branches get no Vercel build (docs/security.md
 * "Report triage"): a preview build of `bugfix/*` would run an agent's
 * unreviewed patch with the staging environment's secrets, and `backlog/*`
 * changes only a document. Every other branch keeps its deployments.
 */
describe("vercel.json git.deploymentEnabled", () => {
	test("bugfix/* and backlog/* are never built", () => {
		expect(vercel.git.deploymentEnabled).toEqual({ "bugfix/*": false, "backlog/*": false });
	});
	test("nothing turns off the branches that deploy", () => {
		const rules = vercel.git.deploymentEnabled as Record<string, boolean>;
		for (const branch of ["main", "staging", "dev", "sentry/*"])
			expect(rules[branch]).toBeUndefined();
	});
});
