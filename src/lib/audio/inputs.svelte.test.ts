import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { audioStub, audioStubContext } from "../../../tests/helpers/audioStub";
import { inputSources } from "./inputs.svelte";

/**
 * Calibrate records through the capture worklet, which it loads into the
 * attached context itself when the page has not. A load refused once (the
 * firewall's 429, a dropped connection) must not stay refused for the
 * context's life: the next press of Calibrate asks for the file again.
 */
describe("inputSources.calibrate after a refused worklet", () => {
	const asked: string[] = [];
	const worklet = { refused: true };
	beforeEach(async () => {
		asked.length = 0;
		worklet.refused = true;
		vi.useFakeTimers();
		vi.stubGlobal("requestAnimationFrame", () => 0);
		vi.stubGlobal("cancelAnimationFrame", () => {});
		vi.stubGlobal("AudioWorkletNode", function () {
			return audioStub();
		});
		for (const node of ["GainNode", "ChannelSplitterNode", "ChannelMergerNode", "AnalyserNode"])
			vi.stubGlobal(node, function () {
				return audioStub();
			});
		const track = { label: "Built-in microphone", stop: () => {}, onended: null };
		Object.defineProperty(globalThis.navigator, "mediaDevices", {
			configurable: true,
			value: {
				getUserMedia: async () => ({ getAudioTracks: () => [track], getTracks: () => [track] }),
				enumerateDevices: async () => [],
			},
		});
		inputSources.attach(
			audioStubContext({
				audioWorklet: {
					addModule: async (url: string) => {
						asked.push(url);
						if (worklet.refused) throw new DOMException("Failed to load worklet", "AbortError");
					},
				},
			}),
			{ monitorOut: audioStub(), onsource: () => {} },
		);
		expect(await inputSources.requestInput("mic")).toBe(true);
	});
	afterEach(() => {
		inputSources.stop("mic");
		inputSources.detach();
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it("asks for the worklet again on the next press", async () => {
		expect(await inputSources.calibrate()).toBeNull();
		expect(asked).toEqual(["/worklets/loop-capture.js"]);
		worklet.refused = false;
		const second = inputSources.calibrate();
		// The clicks are never heard here (no audio runs): the measurement gives up after six seconds.
		await vi.advanceTimersByTimeAsync(6000);
		expect(await second).toBeNull();
		expect(asked).toEqual(["/worklets/loop-capture.js", "/worklets/loop-capture.js"]);
		expect(inputSources.calibrating).toBe(false);
	});
});
