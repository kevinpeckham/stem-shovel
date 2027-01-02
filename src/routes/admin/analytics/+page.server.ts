import { systemOverview } from "#lib/server/data.js";
import { activitySummary } from "#lib/utils/activitySummary.js";
import type { PageServerLoad } from "./$types";

/** How the site is doing at a glance: accounts and users, each by activity group and by month (docs/auth.md, "Analytics"). */
export const load: PageServerLoad = async () => {
	const now = new Date();
	const { accounts, users } = await systemOverview(now);
	return {
		accounts: activitySummary(
			accounts.map((a) => ({ ...a, suspended: a.status !== "active" })),
			now,
		),
		users: activitySummary(
			users.flatMap((u) =>
				u.activity === null ? [] : [{ ...u, activity: u.activity, suspended: !u.isActive }],
			),
			now,
		),
	};
};
