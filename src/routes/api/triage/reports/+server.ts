import { error } from "@sveltejs/kit";
import * as v from "valibot";
import { ENV } from "varlock/env";
import { closeBugReportByTriage, listTriageReports } from "#lib/server/data.js";
import { tokenMatches } from "#lib/utils/tokenMatches.js";
import { TriageCloseSchema } from "#lib/val/TriageCloseSchema.js";
import { TriageScanSchema } from "#lib/val/TriageScanSchema.js";
import type { RequestHandler } from "./$types";

/**
 * The report triage's scan (docs/security.md "Report triage"), which reads only:
 * the open bug reports and the open feature requests a system admin
 * approved, newest first, for `bun run reports:scan` on the dev VM. Open
 * only to a request whose `x-triage-token` equals `TRIAGE_READ_TOKEN`,
 * compared in constant time; an unset, empty or short (< 32 characters)
 * token closes the route. Every refusal is the plain not-found, so the
 * route does not show it exists; neither value is ever logged. The answer
 * is parsed through TriageScanSchema, which keeps only the report fields it
 * names: never a user id, name or address.
 */
export const GET: RequestHandler = async ({ request }) => {
	if (!tokenMatches(request.headers.get("x-triage-token"), ENV.TRIAGE_READ_TOKEN))
		error(404, "Not Found");
	const scan = v.parse(TriageScanSchema, await listTriageReports());
	return Response.json(scan, { headers: { "cache-control": "no-store" } });
};

/**
 * The triage's one write (Kevin, 2026-12-01; docs/security.md "Closing a
 * report"): an open bug report, by id, set to `complete` or `closed`, so
 * the triage can close what it fixed and `bun run reports:close` what
 * Kevin says is done. Behind a token of its own, `TRIAGE_WRITE_TOKEN`
 * (Kevin's choice over sharing the read token), checked as the read's is
 * and refused with the same plain not-found; the read token does not open
 * it, and a stage without the write token cannot be written to. It cannot
 * reopen, answer or delete a
 * report, or touch a feature request (completing one writes to its
 * requester, which is an admin's call): the data layer changes only a row
 * that is a bug and open, and leaves a line in the audit log. With the
 * right token a refusal says why: 400 for a body that is not an id and one
 * of the two statuses, 409 for a report that is not an open bug report.
 */
export const POST: RequestHandler = async ({ request }) => {
	if (!tokenMatches(request.headers.get("x-triage-token"), ENV.TRIAGE_WRITE_TOKEN))
		error(404, "Not Found");
	const body = v.safeParse(TriageCloseSchema, await request.json().catch(() => null));
	if (!body.success) error(400, "Expected { id, status } with status complete or closed");
	const { id, status } = body.output;
	if (!(await closeBugReportByTriage(id, status))) error(409, "Not an open bug report");
	return Response.json({ id, status }, { headers: { "cache-control": "no-store" } });
};
