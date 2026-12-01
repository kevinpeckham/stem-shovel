import { describe, expect, test, vi } from "vite-plus/test";
import type { StemWave } from "#lib/utils/parseStemWave.js";
import { mixWaveOf } from "./mixWave";

const wave = (pairs: number[]): StemWave => ({ pairs: Int8Array.from(pairs), perSecond: 187.5 });
/** A cache that holds the files given by address and counts the asks. */
const cache = (held: Record<string, StemWave>) => ({
	of: vi.fn((url: string) => held[url] ?? null),
});

describe("mixWaveOf", () => {
	test("a buffered player's own detail peaks, made from the decoded audio: nothing is fetched", () => {
		const own = wave([-5, 9]);
		const waves = cache({});
		expect(
			mixWaveOf(
				{ mode: "buffered", mixWave: own, stems: [{ waveUrl: "https://b/a.wave" }] },
				waves,
			),
		).toBe(own);
		expect(waves.of).not.toHaveBeenCalled();
	});

	test("a streamed player's stems' files combined, once every one is held", () => {
		const waves = cache({ "https://b/a.wave": wave([-10, 20]), "https://b/b.wave": wave([-1, 2]) });
		const mix = mixWaveOf(
			{
				mode: "streamed",
				stems: [{ waveUrl: "https://b/a.wave" }, { waveUrl: "https://b/b.wave" }],
			},
			waves,
		)!;
		expect([...mix.pairs]).toEqual([-11, 22]);
	});

	test("null while a file is on its way, with every file asked for so they arrive together", () => {
		const waves = cache({ "https://b/b.wave": wave([-1, 2]) });
		expect(
			mixWaveOf(
				{
					mode: "streamed",
					stems: [{ waveUrl: "https://b/a.wave" }, { waveUrl: "https://b/b.wave" }],
				},
				waves,
			),
		).toBeNull();
		expect(waves.of).toHaveBeenCalledTimes(2);
	});

	test("null, and nothing fetched, when a stem has no file: a mix short of a stem would be wrong", () => {
		const waves = cache({ "https://b/a.wave": wave([-10, 20]) });
		expect(
			mixWaveOf({ mode: "streamed", stems: [{ waveUrl: "https://b/a.wave" }, {}] }, waves),
		).toBeNull();
		expect(waves.of).not.toHaveBeenCalled();
	});

	test("null for a buffered player still loading, and for a player with no stems (a mix's own)", () => {
		const waves = cache({});
		expect(
			mixWaveOf({ mode: "buffered", stems: [{ waveUrl: "https://b/a.wave" }] }, waves),
		).toBeNull();
		expect(mixWaveOf({ stems: [] }, waves)).toBeNull();
		expect(mixWaveOf({ mode: "streamed", stems: [] }, waves)).toBeNull();
		expect(waves.of).not.toHaveBeenCalled();
	});
});
