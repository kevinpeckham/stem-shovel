import { backlogText } from "./backlogText";

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * One approved feature request as a line of docs/backlog.md's "From feature
 * requests" section (the report triage; docs/security.md "Report triage").
 * The request's title and body are public on /feature-requests already, so
 * they are quoted, sanitized by backlogText: the title whole (to 120
 * characters), the body's first 200. The id is a checked nanoid
 * (isReportId), so it is safe in a code span.
 */
export function backlogLine(request: {
	id: string;
	title: string;
	body: string;
	createdAt: number;
	approvedAt: number | null;
}): string {
	const approved =
		request.approvedAt === null ? "not approved" : `approved ${day(request.approvedAt)}`;
	const body = backlogText(request.body, 200);
	return `- **${backlogText(request.title, 120)}** (request \`${request.id}\`, filed ${day(request.createdAt)}, ${approved})${body ? `: ${body}` : ""}`;
}
