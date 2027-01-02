import { ACTIVE_DAYS, NEW_DAYS, type ActivityGroup } from "../constants/activity.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Which of the four groups an account or a user is in (docs/auth.md,
 * "Analytics"). One that was never activated is "new" for its first
 * NEW_DAYS and "never-activated" after; an activated one is "active" while
 * it was used within ACTIVE_DAYS, "dormant" after.
 */
export function activityGroup(
	who: { activated: boolean; createdAt: Date; lastActiveAt: Date | null },
	now: Date,
): ActivityGroup {
	const within = (date: Date | null, days: number) =>
		date !== null && now.getTime() - date.getTime() < days * DAY_MS;
	if (!who.activated) return within(who.createdAt, NEW_DAYS) ? "new" : "never-activated";
	return within(who.lastActiveAt, ACTIVE_DAYS) ? "active" : "dormant";
}
