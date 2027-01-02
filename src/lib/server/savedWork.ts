import { sql } from "drizzle-orm";
import { db, schema } from "#lib/server/db/index.js";

/**
 * What counts as saved work (docs/auth.md, "Analytics"): each table with
 * the column naming who made the row. A new kind of thing people save
 * joins this list, or the accounts that use only it read as never activated.
 */
const workTables = () =>
	[
		[schema.project, schema.project.createdBy],
		[schema.song, schema.song.createdBy],
		[schema.stem, schema.stem.uploadedBy],
		[schema.demo, schema.demo.uploadedBy],
		[schema.songFile, schema.songFile.uploadedBy],
		[schema.idea, schema.idea.createdBy],
		[schema.beat, schema.beat.createdBy],
		[schema.drumKit, schema.drumKit.createdBy],
		[schema.progression, schema.progression.createdBy],
		[schema.chordStyle, schema.chordStyle.createdBy],
		[schema.pianoPreset, schema.pianoPreset.createdBy],
		[schema.ampPreset, schema.ampPreset.createdBy],
		[schema.recordingSession, schema.recordingSession.createdBy],
		[schema.sessionRecording, schema.sessionRecording.uploadedBy],
		[schema.event, schema.event.createdBy],
		[schema.setList, schema.setList.createdBy],
		[schema.contact, schema.contact.createdBy],
	] as const;

/** When the newest saved work was made, by account id and by the id of the user who made it; no entry where there is none. */
export async function savedWork(): Promise<{
	byAccount: Map<string, Date>;
	byUser: Map<string, Date>;
}> {
	const results = await Promise.all(
		workTables().map(([table, maker]) =>
			db
				.select({
					accountId: table.accountId,
					userId: maker,
					latest: sql<number>`max(${table.createdAt})`,
				})
				.from(table)
				.groupBy(table.accountId, maker),
		),
	);
	const byAccount = new Map<string, Date>();
	const byUser = new Map<string, Date>();
	const keep = (map: Map<string, Date>, id: string | null, made: Date) => {
		if (!id) return; // the site's own kits have no account; a deleted user's work has no maker
		const had = map.get(id);
		if (!had || made > had) map.set(id, made);
	};
	for (const row of results.flat()) {
		const made = new Date(Number(row.latest));
		keep(byAccount, row.accountId, made);
		keep(byUser, row.userId, made);
	}
	return { byAccount, byUser };
}
