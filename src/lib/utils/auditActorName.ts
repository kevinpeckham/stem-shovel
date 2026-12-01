import { TRIAGE_AUDIT_PREFIX } from "#lib/constants/triageAudit.js";

/**
 * Who an audit line is by, for /admin's audit log: the user, or the report
 * triage for a line it wrote with no one signed in (a report it closed,
 * docs/security.md "Closing a report"), or "someone" for a user since deleted.
 */
export function auditActorName(line: { user: { name: string } | null; action: string }): string {
	if (line.user) return line.user.name;
	return line.action.startsWith(TRIAGE_AUDIT_PREFIX) ? "The report triage" : "someone";
}
