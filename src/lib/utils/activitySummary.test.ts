import { expect, test } from "vite-plus/test";
import { activitySummary } from "./activitySummary";

const now = new Date("2027-01-31T00:00:00Z");
const row = (
	created: string,
	activity: "active" | "new" | "dormant" | "never-activated",
	suspended = false,
) => ({
	createdAt: new Date(created),
	activity,
	activated: activity === "active" || activity === "dormant",
	suspended,
});

test("the groups add up to the total, and the rate leaves out the newest", () => {
	const s = activitySummary(
		[
			row("2026-03-01", "active"),
			row("2026-12-31T23:59:59Z", "dormant", true),
			row("2027-01-05", "never-activated"),
			row("2027-01-30", "new"),
		],
		now,
	);
	expect(s).toMatchObject({ total: 4, added: 2, suspended: 1, activationRate: 2 / 3 });
	expect(s.groups.map((g) => [g.value, g.count])).toEqual([
		["active", 1],
		["new", 1],
		["dormant", 1],
		["never-activated", 1],
	]);
	expect(s.signUps).toHaveLength(12);
	expect(s.signUps[0]).toEqual({ month: "2026-02", count: 0 });
	expect(s.signUps.slice(-2)).toEqual([
		{ month: "2026-12", count: 1 },
		{ month: "2027-01", count: 2 },
	]);
});

test("no rate when nobody is old enough", () => {
	expect(activitySummary([], now)).toMatchObject({ total: 0, activationRate: null });
});
