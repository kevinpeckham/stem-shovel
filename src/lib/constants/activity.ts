/** When an account or a user counts as new, active or dormant (docs/auth.md, "Analytics"). */

/** Nothing made yet, but signed up no longer ago than this: still "new", not "never activated". */
export const NEW_DAYS = 14;
/** Used within this many days: active; longer ago: dormant. */
export const ACTIVE_DAYS = 30;

/** The four groups, each account and user in exactly one, in the order the pages list them. */
export const ACTIVITY_GROUPS = [
	{ value: "active", label: "Active" },
	{ value: "new", label: "New" },
	{ value: "dormant", label: "Dormant" },
	{ value: "never-activated", label: "Never activated" },
] as const;

export type ActivityGroup = (typeof ACTIVITY_GROUPS)[number]["value"];
