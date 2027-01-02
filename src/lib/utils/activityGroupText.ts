import { ACTIVITY_GROUPS, type ActivityGroup } from "../constants/activity.js";
import { formatDate } from "./formatDate.js";

/** A row's activity on the admin's lists: "Dormant, last active Oct 3, 2026". */
export function activityGroupText(row: {
	activity: ActivityGroup | null;
	lastActiveAt: Date | null;
}): string {
	const label = ACTIVITY_GROUPS.find((g) => g.value === row.activity)?.label ?? "Not counted";
	return row.lastActiveAt ? `${label}, last active ${formatDate(row.lastActiveAt)}` : label;
}
