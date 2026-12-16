import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { audioStub, audioStubContext } from "../../../tests/helpers/audioStub";

/** What the looper told the person (state/notifications) and what it told Sentry (utils/reportAudioStart). */
const said = vi.hoisted(() => ({ notify: vi.fn(), report: vi.fn(async () => {}) }));
vi.mock("#lib/state/notifications.svelte.js", async (original) => ({
	...(await original<Record<string, unknown>>()),
	notify: said.notify,
}));
vi.mock("#lib/utils/reportAudioStart.js", () => ({ reportAudioStart: said.report }));
const { looper } = await import("./looper.svelte");

/**
 * A start that fails partway (the firewall answering 429 for the capture
 * worklet's file, a dropped connection) must not leave the looper holding
 * a context with nothing built on it: open() would then answer as if the
 * looper were open. The next gesture starts afresh.
 */
describe("looper.open after a failed start", () => {
	let made = 0;
	let closed = 0;
	beforeEach(() => {
		made = 0;
		closed = 0;
		said.notify.mockClear();
		said.report.mockClear();
		vi.stubGlobal("requestAnimationFrame", () => 0);
		vi.stubGlobal("cancelAnimationFrame", () => {});
		vi.stubGlobal("AudioContext", function () {
			made += 1;
			return audioStubContext({
				audioWorklet: {
					addModule: async () => {
						throw new DOMException("Failed to load worklet", "AbortError");
					},
				},
				close: async () => {
					closed += 1;
				},
			});
		});
		for (const node of ["AudioWorkletNode", "GainNode", "ConstantSourceNode", "OscillatorNode"])
			vi.stubGlobal(node, function () {
				return audioStub();
			});
	});
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("starts afresh on the next try, closing the context the failed start made", async () => {
		await expect(looper.open()).rejects.toThrow("The audio could not start. Try again.");
		await expect(looper.open()).rejects.toThrow("The audio could not start. Try again.");
		expect([made, closed]).toEqual([2, 2]);
		expect(looper.ready).toBe(false);
	});

	it("tells Sentry once for a failed start, tagged as the looper's", async () => {
		await expect(looper.open()).rejects.toThrow();
		expect(said.report.mock.calls.map((call) => (call as unknown[])[1])).toEqual(["looper"]);
	});

	it("toggle() says so when Play cannot start, and no rejection escapes", async () => {
		const escaped: unknown[] = [];
		const onRejection = (reason: unknown) => escaped.push(reason);
		process.on("unhandledRejection", onRejection);
		try {
			looper.toggle();
			await new Promise((done) => setTimeout(done, 20));
			expect(said.notify.mock.calls).toEqual([
				["The audio could not start. Try again.", { kind: "error" }],
			]);
			expect(looper.phase).toBe("idle");
			expect(escaped).toEqual([]);
		} finally {
			process.off("unhandledRejection", onRejection);
		}
	});

	it("warm() leaves a failed start to the action that needs the looper: no rejection escapes", async () => {
		const escaped: unknown[] = [];
		const onRejection = (reason: unknown) => escaped.push(reason);
		process.on("unhandledRejection", onRejection);
		try {
			looper.warm();
			await new Promise((done) => setTimeout(done, 20));
			expect(closed).toBe(1);
			expect(escaped).toEqual([]);
		} finally {
			process.off("unhandledRejection", onRejection);
		}
	});
});
