import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { looper } from "./looper.svelte";

/** A stand-in for any audio node or param: every property is another, every call answers one. */
function stub(): never {
	const props = new Map<PropertyKey, unknown>();
	return new Proxy(function () {}, {
		get(_t, k) {
			if (k === "then") return undefined;
			if (k === Symbol.toPrimitive) return () => 0;
			if (!props.has(k)) props.set(k, stub());
			return props.get(k);
		},
		set(_t, k, v) {
			props.set(k, v);
			return true;
		},
		apply: () => stub(),
		construct: () => stub() as object,
	}) as never;
}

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
		vi.stubGlobal("requestAnimationFrame", () => 0);
		vi.stubGlobal("cancelAnimationFrame", () => {});
		vi.stubGlobal("AudioContext", function () {
			made += 1;
			const base: Record<PropertyKey, unknown> = {
				currentTime: 0,
				sampleRate: 48000,
				state: "running",
				audioWorklet: {
					addModule: async () => {
						throw new DOMException("Failed to load worklet", "AbortError");
					},
				},
				resume: async () => {},
				close: async () => {
					closed += 1;
				},
			};
			return new Proxy(base, {
				get: (t, k) => (k in t ? t[k] : ((t[k] = stub()), t[k])),
			});
		});
		for (const node of ["AudioWorkletNode", "GainNode", "ConstantSourceNode", "OscillatorNode"])
			vi.stubGlobal(node, function () {
				return stub();
			});
	});
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("starts afresh on the next try, closing the context the failed start made", async () => {
		await expect(looper.open()).rejects.toThrow("Failed to load worklet");
		await expect(looper.open()).rejects.toThrow("Failed to load worklet");
		expect([made, closed]).toEqual([2, 2]);
		expect(looper.ready).toBe(false);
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
