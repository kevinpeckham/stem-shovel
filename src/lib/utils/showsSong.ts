/** A song and one of its arrangements (null for Main): what an upload, a scan or a check is about. */
export interface SongTarget {
	id: string;
	arrangementId: string | null;
}

/**
 * Whether the page still shows the song (and arrangement) an action was
 * begun on. `shown` reads the page's data as it is now: the song page's
 * component is kept from one song to the next and its props stay live
 * after it is gone, so an upload, a scan or the AI's check that outlives
 * the visit must ask before it acts on "the song" (FINDINGS.md, "A
 * component's props follow the page after it is gone"). False too on a
 * page that is no song's, where the data holds none and a prop read from
 * it throws.
 */
export function showsSong(
	shown: () => { id: string; arrangementId?: string | null } | null | undefined,
	target: SongTarget,
): boolean {
	try {
		const song = shown();
		return !!song && song.id === target.id && (song.arrangementId ?? null) === target.arrangementId;
	} catch {
		return false;
	}
}
