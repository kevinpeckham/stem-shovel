import { error } from "@sveltejs/kit";
import * as v from "valibot";
import { ENV } from "varlock/env";
import { listTriageReports } from "#lib/server/data.js";
import { tokenMatches } from "#lib/utils/tokenMatches.js";
import { TriageScanSchema } from "#lib/val/TriageScanSchema.js";
import type { RequestHandler } from "./$types";

/**
 * The report triage's read-only scan (docs/security.md "Report triage"):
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
