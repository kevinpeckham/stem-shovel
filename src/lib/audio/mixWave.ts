import { combineStemWaves } from "#lib/utils/combineStemWaves.js";
import type { StemWave } from "#lib/utils/parseStemWave.js";
import { stemWaves } from "./stemWaves.svelte";

/** What `mixWaveOf` reads of a player: the stem engine, or a mix's own player (no stems, so no detail). */
export interface MixWaveSource {
	mode?: "buffered" | "streamed";
	/** A buffered player's own, made from the decoded audio (`computeMix` in audio/peaks.ts). */
	mixWave?: StemWave | null;
	stems: { waveUrl?: string | null }[];
}

/**
 * The mix's detail peaks for the Comments row zoomed in (docs/stem-engine.md
 * "Detail for a streamed stem"), or null for the row to keep its 1,024
 * peaks. A buffered player has its own, from the audio it decoded. A
 * streamed player has none to sum, so its stems' files are combined
 * (utils/combineStemWaves.ts) once every one is held: the zoomed stem rows
 * ask the same cache for the same files, so nothing is fetched twice.
 * Every file is asked for before the answer, so they arrive together. A
 * stem without a file (its rendition predates them and its job has not
 * run) keeps the row on its peaks, and nothing is fetched for it: a mix
 * short of a stem would be wrong. Call it only when zoomed: the ask is
 * what starts a fetch.
 */
export function mixWaveOf(
	source: MixWaveSource,
	waves: { of(url: string): StemWave | null } = stemWaves,
): StemWave | null {
	if (source.mixWave) return source.mixWave;
	if (source.mode !== "streamed") return null;
	const urls = source.stems.map((s) => s.waveUrl);
	if (!urls.length || urls.some((url) => !url)) return null;
	const held = urls.map((url) => waves.of(url!));
	return held.every((w) => w !== null) ? combineStemWaves(held) : null;
}
