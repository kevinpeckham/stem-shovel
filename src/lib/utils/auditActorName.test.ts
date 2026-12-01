import { expect, test } from "vite-plus/test";
import { auditActorName } from "./auditActorName";

test("an audit line is by its user, by the report triage when the triage wrote it, else by someone (a deleted user)", () => {
	expect(auditActorName({ user: { name: "Ann" }, action: "GET /acme/projects" })).toBe("Ann");
	expect(auditActorName({ user: null, action: "triage: bug report b1 complete" })).toBe(
		"The report triage",
	);
	expect(auditActorName({ user: null, action: "GET /acme/projects" })).toBe("someone");
	// A person's request is theirs whatever its path says.
	expect(auditActorName({ user: { name: "Ann" }, action: "triage: x" })).toBe("Ann");
});
