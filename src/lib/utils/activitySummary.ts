import { ACTIVITY_GROUPS, NEW_DAYS, type ActivityGroup } from "../constants/activity.js";
import { monthlyCounts, type MonthCount } from "./monthlyCounts.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The numbers /admin/analytics shows for the accounts, and again for the users. */
export interface ActivitySummary {
	total: number;
	/** Created in the last 30 days. */
	added: number;
	suspended: number;
	groups: { value: ActivityGroup; label: string; count: number }[];
	/** Of those past their first NEW_DAYS, the share (0..1) that was ever activated; null when none is that old. */
	activationRate: number | null;
	signUps: MonthCount[];
}

/** Counts the accounts, or the users, for /admin/analytics (docs/auth.md, "Analytics"). The groups add up to the total: a suspended one is counted in its group too. */
export function activitySummary(
	rows: readonly {
		createdAt: Date;
		activity: ActivityGroup;
		activated: boolean;
		suspended: boolean;
	}[],
	now: Date,
): ActivitySummary {
	const age = (r: { createdAt: Date }) => now.getTime() - r.createdAt.getTime();
	const settled = rows.filter((r) => age(r) >= NEW_DAYS * DAY_MS);
	return {
		total: rows.length,
		added: rows.filter((r) => age(r) < 30 * DAY_MS).length,
		suspended: rows.filter((r) => r.suspended).length,
		groups: ACTIVITY_GROUPS.map((g) => ({
			...g,
			count: rows.filter((r) => r.activity === g.value).length,
		})),
		activationRate: settled.length
			? settled.filter((r) => r.activated).length / settled.length
			: null,
		signUps: monthlyCounts(
			rows.map((r) => r.createdAt),
			now,
		),
	};
}
