import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { audioStub, audioStubContext } from "../../../tests/helpers/audioStub";
import { stereoFill } from "./stereoFill";

/** The fill's node on a context whose module load a test can refuse (the fill's own arithmetic is in stereoFill.worklet.test.ts). */
describe("stereoFill", () => {
	const asked: string[] = [];
	const worklet = { refused: false };
	const context = () =>
		audioStubContext({
			audioWorklet: {
				addModule: async (url: string) => {
					asked.push(url);
					if (worklet.refused) throw new DOMException("Failed to load worklet", "AbortError");
				},
			},
		});
	beforeEach(() => {
		asked.length = 0;
		worklet.refused = false;
		vi.stubGlobal("AudioWorkletNode", function () {
			return audioStub();
		});
	});
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("adds the module to a context once, however many fills it makes", async () => {
		const ctx = context();
		await stereoFill(ctx);
		await stereoFill(ctx);
		expect(asked).toEqual(["/worklets/stereo-fill.js"]);
	});

	it("a load refused once is tried again on the next call, in the same context", async () => {
		const ctx = context();
		worklet.refused = true;
		await expect(stereoFill(ctx)).rejects.toThrow("Failed to load worklet");
		worklet.refused = false;
		await expect(stereoFill(ctx)).resolves.toBeDefined();
		expect(asked).toHaveLength(2);
	});
});
