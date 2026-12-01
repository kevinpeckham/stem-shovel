import { SvelteMap } from "svelte/reactivity";
import { parseStemWave, type StemWave } from "#lib/utils/parseStemWave.js";

/** A failed fetch is tried again no sooner than this. */
const RETRY_MS = 30_000;
/** Files held: about 90 KB each for a four-minute stem, so a few large songs' worth. */
const KEEP = 96;

/** The file behind an address, whatever its signature (a private song's addresses are presigned anew each load). */
const keyOf = (url: string) => url.split("?")[0]!;

/**
 * The stems' detail peaks in this browser (constants/stemWave.ts;
 * docs/stem-engine.md "Zoom"): a zoomed row of a streamed stem asks for
 * its file by address and draws from the stored 1,024 peaks until it
 * lands. Nothing is fetched until a row asks, so a song played at fit, or
 * decoded in memory, never fetches one. A file is immutable (each render
 * has its own address), so it is fetched once and held, the oldest going
 * when more than `keep` are held. The held files are reactive: a row that
 * read null draws again when its file arrives.
 */
export class StemWaves {
	#held = new SvelteMap<string, StemWave>();
	/** When each file was asked for, in asking order: the fetch runs once, and a failure waits RETRY_MS. */
	#asked = new Map<string, number>();
	#keep: number;

	constructor(keep = KEEP) {
		this.#keep = keep;
	}

	/** The detail peaks at `url`, or null until they are fetched (and when they could not be). The first ask starts the fetch. */
	of(url: string): StemWave | null {
		if (typeof window === "undefined") return null;
		const key = keyOf(url);
		const held = this.#held.get(key);
		if (held) return held;
		const asked = this.#asked.get(key);
		if (asked === undefined || Date.now() - asked > RETRY_MS) {
			this.#asked.delete(key);
			this.#asked.set(key, Date.now());
			void this.#fetch(key, url);
		}
		return null;
	}

	async #fetch(key: string, url: string): Promise<void> {
		try {
			const res = await fetch(url);
			const wave = res.ok ? parseStemWave(await res.arrayBuffer()) : null;
			// Dropped while it was on its way (more asked for since): not held.
			if (!wave || !this.#asked.has(key)) return;
			this.#held.set(key, wave);
			this.#trim();
		} catch {
			// Offline, or the address expired: the row keeps its coarser peaks, and a later ask tries again.
		}
	}

	#trim(): void {
		for (const key of this.#asked.keys()) {
			if (this.#asked.size <= this.#keep) return;
			this.#asked.delete(key);
			this.#held.delete(key);
		}
	}
}

/** The one cache every player on the page shares. */
export const stemWaves = new StemWaves();
