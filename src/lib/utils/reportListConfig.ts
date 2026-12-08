import type { ListViewConfig } from "./applyListView.js";

/** What of a bug report or a feature request the admin's list is searched, sorted and filtered by. */
interface ReportRow {
	title: string;
	body: string;
	status: "open" | "complete" | "closed";
	priority: "high" | "medium" | "low" | null;
	response: string;
	pageUrl: string;
	contactEmail: string | null;
	score: number;
	approvedAt: Date | null;
	createdAt: Date;
	reporter: { name: string; email?: string | null } | null;
}

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const;

/**
 * The admin's bug reports and feature requests as a searchable list
 * (components/ListControls.svelte): the search reads the title, the
 * report, our reply, the page it was sent from, the reporter and both
 * addresses; it opens in the order the server gave (open ones first,
 * newest first within a status). Feature requests add votes, priority
 * and approval, which bug reports do not have.
 */
export function reportListConfig<T extends ReportRow>(kind: "bug" | "feature"): ListViewConfig<T> {
	const feature = kind === "feature";
	return {
		text: (r) => [
			r.title,
			r.body,
			r.response,
			r.pageUrl,
			r.contactEmail,
			r.reporter?.name,
			r.reporter?.email,
		],
		sorts: [
			{ id: "status", label: "Open first" },
			{ id: "newest", label: "Newest", value: (r) => r.createdAt, dir: "desc" },
			{ id: "oldest", label: "Oldest", value: (r) => r.createdAt },
			...(feature
				? [
						{ id: "votes", label: "Most votes", value: (r: T) => r.score, dir: "desc" as const },
						{
							id: "priority",
							label: "Priority",
							value: (r: T) => (r.priority ? PRIORITY_RANK[r.priority] : null),
						},
					]
				: []),
		],
		filters: [
			{
				id: "status",
				label: "Status",
				options: [
					{ value: "open", label: "Open" },
					{ value: "complete", label: "Complete" },
					{ value: "closed", label: "Closed" },
				],
				test: (r, value) => r.status === value,
			},
			...(feature
				? [
						{
							id: "approval",
							label: "Public page",
							options: [
								{ value: "approved", label: "Approved" },
								{ value: "waiting", label: "Waiting" },
							],
							test: (r: T, value: string) => (r.approvedAt !== null) === (value === "approved"),
						},
					]
				: []),
		],
	};
}
