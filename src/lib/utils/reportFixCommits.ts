import { isReportId } from "./isReportId";

/**
 * The `git log --format` that `reportFixCommits` reads: the full hash, a unit separator, then
 * the values of the commit's `Fixes-Report` trailers joined by a record separator. Git's own
 * trailer parsing matches the key in any letter case and takes only the message's trailer
 * block, so the words in a subject or a body paragraph never count; `unfold` keeps a value
 * on its commit's line.
 */
export const REPORT_FIX_LOG_FORMAT =
	"%H%x1f%(trailers:key=Fixes-Report,valueonly=true,unfold=true,separator=%x1e)";

const HASH = /^[0-9a-f]{40}$/;

/**
 * Which commit names which report as fixed by hand (docs/security.md "Closing a report"): the
 * report id to the commit's hash, from what `git log --format=<REPORT_FIX_LOG_FORMAT>` printed.
 * A commit may name several reports; when several commits name one, the newest (the first in
 * the log) wins. Only ids that pass `isReportId` count, since an id goes on to a request;
 * blank, malformed and trailer-less lines are skipped.
 */
export function reportFixCommits(log: string): Map<string, string> {
	const fixes = new Map<string, string>();
	for (const line of log.split("\n")) {
		const [sha, values, ...rest] = line.replace(/\r$/, "").split("\x1f");
		if (!HASH.test(sha ?? "") || values === undefined || rest.length) continue;
		for (const value of values.split("\x1e")) {
			const id = value.trim();
			if (isReportId(id) && !fixes.has(id)) fixes.set(id, sha);
		}
	}
	return fixes;
}
