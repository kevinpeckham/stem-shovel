import { CHORDS_KEY_SURE } from "#lib/constants/chordsKey.js";
import { aiAvailable, KEY_FROM_CHORDS_MODEL, keyFromChordsWithAi } from "#lib/server/aiDetect.js";
import { replaceSongKey, setSongKeyChords, songForChordsKey } from "#lib/server/data.js";
import { changesWithChordsKey } from "#lib/utils/changesWithChordsKey.js";
import type { ChordminiRuns } from "#lib/utils/chordminiRuns.js";
import { errorMessage } from "#lib/utils/errorMessage.js";
import { keyFromChords } from "#lib/utils/keyFromChords.js";
import type { ChordsKey } from "#lib/utils/songKeyReads.js";

/**
 * The song's key from the chord model's runs (docs/audio-engine.md, "The
 * key from the chords"): the rule (`keyFromChords`), taken at its word
 * when its margin is `CHORDS_KEY_SURE` or more; under that the model reads
 * the same chord list and its answer is the key. With no model at hand, or
 * an answer that failed or did not parse, the read is the rule's best
 * guess and not `sure`, so it is offered and never replaces a key by
 * itself. Null when the runs hold no chords.
 */
export async function readChordsKey(
	chords: ChordminiRuns,
	mix: string,
	who: { userId: string | null; songId: string },
): Promise<ChordsKey | null> {
	const rule = keyFromChords(chords);
	if (rule.keys.length === 0) return null;
	const byRule = (sure: boolean, ai: ChordsKey["ai"]): ChordsKey => ({
		mix,
		rule,
		ai,
		keys: rule.keys,
		source: "chords",
		sure,
	});
	if (rule.margin >= CHORDS_KEY_SURE) return byRule(true, null);
	if (!aiAvailable()) return byRule(false, null);
	let answer: Awaited<ReturnType<typeof keyFromChordsWithAi>>;
	try {
		answer = await keyFromChordsWithAi(chords, who);
	} catch (e) {
		answer = { keys: null, error: errorMessage(e) };
	}
	const ai = { model: KEY_FROM_CHORDS_MODEL, ...answer };
	if (!answer.keys) return byRule(false, ai);
	return { mix, rule, ai, keys: answer.keys, source: "chords-ai", sure: true };
}

/** The song's chords when they can be read for a key: there, and neither the song nor its project marked "no AI". */
async function readableSong(songId: string) {
	const row = await songForChordsKey(songId);
	if (!row?.chordsJson || !row.chordsKey || row.noAi || row.project.noAi) return null;
	return { ...row, chordsJson: row.chordsJson, chordsKey: row.chordsKey };
}

/**
 * The chords job's last step: the key read from the runs it has just
 * stored, kept on the song, and put in place of the song's key while that
 * is still the one the app set itself (`changesWithChordsKey`; a typed key
 * stays). "replaced" when the song's key changed, "kept" when the read was
 * only stored, "none" when there was nothing to read.
 */
export async function applyChordsKey(songId: string): Promise<"replaced" | "kept" | "none"> {
	const row = await readableSong(songId);
	if (!row) return "none";
	const read = await readChordsKey(row.chordsJson, row.chordsKey, { userId: null, songId });
	if (!read) return "none";
	await setSongKeyChords(songId, read);
	const next = changesWithChordsKey(row.changes, row.keySet, read);
	if (!next) return "kept";
	// Only onto the changes the read was decided against: an edit made meanwhile wins.
	return (await replaceSongKey(songId, row.changes, next.changes, next.keySet))
		? "replaced"
		: "kept";
}

/**
 * The chords' key for a member's Scan stems: the stored read when it is for
 * the chords of the song's current mix, else read now (the model asked as
 * that member where the rule is unsure) and stored. Nothing is replaced:
 * the scan offers it. Null when the chords are missing or behind the mix,
 * the song is not this account's, or it is marked "no AI".
 */
export async function chordsKeyFor(
	accountId: string,
	songId: string,
	userId: string,
): Promise<ChordsKey | null> {
	const row = await readableSong(songId);
	if (!row || row.accountId !== accountId || row.chordsKey !== row.mixKey) return null;
	if (row.keyChords?.mix === row.chordsKey) return row.keyChords;
	const read = await readChordsKey(row.chordsJson, row.chordsKey, { userId, songId });
	if (read) await setSongKeyChords(songId, read);
	return read;
}
