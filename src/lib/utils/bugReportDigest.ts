/** One report as the digest reads it: the `bug_report` row, with the vote score and, only when asked for, who sent it. */
export interface BugReportDigestRow {
	id: string;
	kind: string;
	status: string;
	priority: string | null;
	title: string;
	body: string;
	pageUrl: string;
	userAgent: string;
	response: string;
	flags: string;
	score: number;
	/** When it was filed, in milliseconds. */
	createdAt: number;
	/** When a system admin approved a feature request for the public page, in milliseconds; null or absent until then. */
	approvedAt?: number | null;
	/** The reporter's name and address; left out of the digest when absent. */
	reporter?: string | null;
	/** The address the reporter offered for follow-up; left out of the digest when absent. */
	contactEmail?: string | null;
}

const DAY = 24 * 60 * 60 * 1000;
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function age(createdAt: number, now: number): string {
	const days = Math.floor((now - createdAt) / DAY);
	if (days <= 0) return "today";
	return `${days} day${days === 1 ? "" : "s"} ago`;
}

/** A labeled line, or none when there is nothing to say; later lines of the text line up under the first. */
function labeled(label: string, text: string | null | undefined): string[] {
	if (!text) return [];
	const pad = " ".repeat(label.length + 2);
	return text.split("\n").map((line, i) => `   ${i === 0 ? `${label}: ` : pad}${line}`);
}

/** The line of facts under a report's title. */
function facts(r: BugReportDigestRow, now: number): string {
	return [
		r.kind,
		r.status,
		r.approvedAt ? `approved ${day(r.approvedAt)}` : "",
		r.priority ? `${r.priority} priority` : "",
		r.score !== 0 ? `score ${r.score > 0 ? "+" : ""}${r.score}` : "",
		`${age(r.createdAt, now)} (${day(r.createdAt)})`,
		`id ${r.id}`,
	]
		.filter(Boolean)
		.join(" · ");
}

/**
 * Bug reports or feature requests as plain text for reading in a terminal
 * (scripts/bug-reports.ts, `bun run db:bug-reports`): each numbered in the
 * order given, with what the form captured and what the reporter wrote.
 */
export function bugReportDigest(rows: BugReportDigestRow[], { now }: { now: number }): string {
	if (rows.length === 0) return "No reports.";
	return rows
		.map((r, i) =>
			[
				`${i + 1}. ${r.title}`,
				`   ${facts(r, now)}`,
				...labeled("page", r.pageUrl),
				...labeled("browser", r.userAgent),
				...labeled("reporter", r.reporter),
				...labeled("may be emailed at", r.contactEmail),
				...labeled("flagged words", r.flags),
				...labeled("response", r.response),
				"",
				...r.body.split("\n").map((line) => (line ? `   ${line}` : "")),
			].join("\n"),
		)
		.join("\n\n");
}
