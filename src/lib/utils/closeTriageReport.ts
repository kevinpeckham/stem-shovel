import type { TriageCloseStatus } from "../val/TriageCloseSchema";
import { isReportId } from "./isReportId";

/** What each refusal of `POST /api/triage/reports` means to whoever ran the command. */
const REFUSALS: Record<number, string> = {
	404: "TRIAGE_WRITE_TOKEN is wrong or not set on that stage, or the stage was built before it was set",
	409: "not an open bug report (already closed, a feature request, or an unknown id)",
};

/**
 * Closes one open bug report through the triage's token-gated route
 * (docs/security.md "Closing a report"; `bun run reports:close` and the
 * daily triage). `token` is TRIAGE_WRITE_TOKEN, not the scan's read
 * token. It goes to `base`'s own origin only, with any
 * `headers` the caller adds for that origin (the firewall's bypass), and a
 * redirect is not followed, so it cannot leave the stage. Never throws, and
 * an error never carries the token.
 */
export async function closeTriageReport(opts: {
	/** The stage, e.g. https://www.stemshovel.com; only its origin is used. */
	base: string;
	id: string;
	status: TriageCloseStatus;
	token: string | undefined;
	headers?: Record<string, string>;
	fetch?: typeof fetch;
}): Promise<{ ok: true } | { ok: false; error: string }> {
	if (!opts.token)
		return { ok: false, error: "TRIAGE_WRITE_TOKEN is not set (run through varlock)" };
	if (!isReportId(opts.id))
		return { ok: false, error: `not a report id: ${JSON.stringify(opts.id)}` };
	let url: URL;
	try {
		url = new URL("/api/triage/reports", new URL(opts.base).origin);
	} catch {
		return { ok: false, error: `not a URL: ${JSON.stringify(opts.base)}` };
	}
	try {
		const res = await (opts.fetch ?? fetch)(url, {
			method: "POST",
			headers: {
				...opts.headers,
				"x-triage-token": opts.token,
				"content-type": "application/json",
				accept: "application/json",
			},
			body: JSON.stringify({ id: opts.id, status: opts.status }),
			// A redirect could point anywhere; the token must not follow it.
			redirect: "manual",
		});
		if (res.status === 200) return { ok: true };
		const why = REFUSALS[res.status];
		return { ok: false, error: `POST ${url.href} answered ${res.status}${why ? `: ${why}` : ""}` };
	} catch (e) {
		return {
			ok: false,
			error: `POST ${url.href} failed: ${e instanceof Error ? e.message : String(e)}`,
		};
	}
}
