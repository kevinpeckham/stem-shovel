import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { createStemWave } from "#lib/utils/createStemWave.js";
import { StemWaves } from "./stemWaves.svelte";

/** A detail peaks file of one bin. */
function file(): ArrayBuffer {
	const fold = createStemWave({ channels: 1, samplesPerBin: 256, rate: 48000 });
	fold.push(new Uint8Array([0, 64]));
	return fold.finish().buffer;
}
const answer = (body: ArrayBuffer, ok = true) =>
	({ ok, arrayBuffer: async () => body }) as unknown as Response;
const fetched = vi.fn<(url: string) => Promise<Response>>();

beforeEach(() => {
	vi.useFakeTimers();
	fetched.mockReset();
	fetched.mockImplementation(async () => answer(file()));
	vi.stubGlobal("window", {});
	vi.stubGlobal("fetch", fetched);
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});
/** Lets the fetch and its parse land. */
const settle = () => vi.advanceTimersByTimeAsync(0);

describe("StemWaves", () => {
	test("the first ask starts one fetch and answers null; once it lands every ask has the peaks", async () => {
		const waves = new StemWaves();
		expect(waves.of("https://b/a.wave")).toBeNull();
		expect(waves.of("https://b/a.wave")).toBeNull();
		expect(fetched).toHaveBeenCalledTimes(1);
		await settle();
		const wave = waves.of("https://b/a.wave");
		expect(wave?.perSecond).toBe(187.5);
		expect([...wave!.pairs]).toEqual([0, 64]);
		expect(fetched).toHaveBeenCalledTimes(1);
	});

	test("a presigned address is the same file whatever its signature", async () => {
		const waves = new StemWaves();
		waves.of("https://b/a.wave?sig=1");
		await settle();
		expect(waves.of("https://b/a.wave?sig=2")).not.toBeNull();
		expect(fetched).toHaveBeenCalledTimes(1);
	});

	test("an answer that is not a detail peaks file, an error status or a failed fetch leaves null, and is asked again only after a while", async () => {
		const waves = new StemWaves();
		fetched.mockResolvedValueOnce(answer(new ArrayBuffer(40)));
		fetched.mockResolvedValueOnce(answer(file(), false));
		fetched.mockRejectedValueOnce(new Error("offline"));
		for (const url of ["https://b/1.wave", "https://b/2.wave", "https://b/3.wave"]) {
			waves.of(url);
			await settle();
			expect(waves.of(url)).toBeNull();
		}
		expect(fetched).toHaveBeenCalledTimes(3);
		await vi.advanceTimersByTimeAsync(31_000);
		waves.of("https://b/3.wave");
		await settle();
		expect(fetched).toHaveBeenCalledTimes(4);
		expect(waves.of("https://b/3.wave")).not.toBeNull();
	});

	test("holds the newest files up to its limit; an older one is fetched again when asked for", async () => {
		const waves = new StemWaves(2);
		for (const n of [1, 2, 3]) waves.of(`https://b/${n}.wave`);
		await settle();
		expect(waves.of("https://b/3.wave")).not.toBeNull();
		expect(waves.of("https://b/2.wave")).not.toBeNull();
		expect(fetched).toHaveBeenCalledTimes(3);
		expect(waves.of("https://b/1.wave")).toBeNull();
		expect(fetched).toHaveBeenCalledTimes(4);
	});

	test("on the server nothing is fetched", () => {
		vi.stubGlobal("window", undefined);
		expect(new StemWaves().of("https://b/a.wave")).toBeNull();
		expect(fetched).not.toHaveBeenCalled();
	});
});
