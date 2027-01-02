import { and, eq, isNull, lt, or } from "drizzle-orm";
import { db, schema } from "#lib/server/db/index.js";
import { background } from "#lib/server/background.js";

/** How far behind `user.last_active_at` may run: one write per person per hour is plenty for a figure read in days. */
const EVERY_MS = 60 * 60 * 1000;
/** When this instance last wrote each person's stamp, so most requests skip the database. */
const written = new Map<string, number>();

/**
 * Records that a signed-in person used the app (`user.last_active_at`,
 * docs/auth.md "Analytics"), after the response and at most once an hour.
 * Sign-ins alone understate use: a session lasts for weeks.
 */
export function noteActivity(userId: string, now = new Date()): void {
	const last = written.get(userId);
	if (last !== undefined && now.getTime() - last < EVERY_MS) return;
	written.set(userId, now.getTime());
	background(
		async () => {
			const { user } = schema;
			// Another instance may have written it within the hour.
			const stale = or(
				isNull(user.lastActiveAt),
				lt(user.lastActiveAt, new Date(now.getTime() - EVERY_MS)),
			);
			await db
				.update(user)
				.set({ lastActiveAt: now })
				.where(and(eq(user.id, userId), stale));
		},
		{ kind: "note-activity" },
	);
}
