import type { SongChange } from "#lib/val/SongChangeSchema.js";
import type { KeyReadSource, KeySetByApp } from "./songKeyReads";

/** What the app has just set as a song's key (`song.key_set`): the key rows among the changes it saved, in order, and what read them. */
export function keySetOf(source: KeyReadSource, changes: SongChange[]): KeySetByApp {
	return {
		source,
		keys: changes
			.filter((c) => c.kind === "key")
			.map(({ start, value }) => ({ start, value }))
			.sort((a, b) => a.start - b.start),
	};
}
