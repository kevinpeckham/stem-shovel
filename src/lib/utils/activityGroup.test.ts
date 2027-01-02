import { expect, test } from "vite-plus/test";
import { activityGroup } from "./activityGroup";

const now = new Date("2027-01-31T00:00:00Z");
const ago = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

test.each([
	["nothing made, 13 days in", false, 13, 0, "new"],
	["nothing made, 14 days in, even if used today", false, 14, 0, "never-activated"],
	["used 29 days ago", true, 90, 29, "active"],
	["used 30 days ago", true, 90, 30, "dormant"],
	["activated on its first day", true, 0, 0, "active"],
	["activated, never seen", true, 90, null, "dormant"],
] as const)("%s", (_, activated, created, used, group) => {
	const lastActiveAt = used === null ? null : ago(used);
	expect(activityGroup({ activated, createdAt: ago(created), lastActiveAt }, now)).toBe(group);
});
