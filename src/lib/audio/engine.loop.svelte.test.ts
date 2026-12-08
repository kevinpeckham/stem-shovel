import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { fakeAudioBuffer } from "../../../tests/helpers/fakeAudioBuffer";
import type { StemSource } from "./types";

/**
 * The selection and the loop in the engine (docs/stem-engine.md, "Loop"):
 * where Play starts when a stretch loops, and a seek that lets go of the
 * selection. The context is an inert fake that records each source's
 * start (the context's time, and where in the buffer); every stem decodes
 * to ten seconds.
 */
vi.mock("#lib/audio/mediaCache.js", () => ({
	mediaCache: { available: false, read: async () => null, write: async () => false },
}));
vi.mock("@sentry/sveltekit", () => ({ captureMessage: vi.fn() }));

const { StemEngine } = await import("./engine.svelte");

/** Every source started since the last reset: where in the buffer, and where it was told to stop. */
let started: { from: number; stops: number | null }[] = [];
function fakeNode() {
	return {
		connect() {},
		disconnect() {},
		gain: { value: 1, cancelScheduledValues() {}, setTargetAtTime() {} },
		pan: { value: 0, cancelScheduledValues() {}, setTargetAtTime() {} },
	};
}
class FakeAudioContext {
	state = "running";
	currentTime = 0;
	sampleRate = 32000;
	destination = {};
	audioWorklet = { addModule: async () => {} };
	createGain = fakeNode;
	createStereoPanner = fakeNode;
	createChannelMerger = fakeNode;
	createChannelSplitter = fakeNode;
	createAnalyser = () => ({ ...fakeNode(), fftSize: 2048, getFloatTimeDomainData() {} });
	createBuffer(n: number, length: number, sampleRate: number) {
		return fakeAudioBuffer(
			Array.from({ length: n }, () => new Float32Array(length)),
			sampleRate,
		);
	}
	createBufferSource() {
		const record = { from: 0, stops: null as number | null };
		return {
			buffer: null,
			connect() {},
			disconnect() {},
			start(when: number, from: number) {
				record.from = from;
				started.push(record);
			},
			stop(when?: number) {
				if (when !== undefined) record.stops = when;
			},
			onended: null,
		};
	}
	decodeAudioData = async () => fakeAudioBuffer([new Float32Array(320_000)]);
	resume = async () => {};
	close = async () => {};
}
const src = (id: string): StemSource => ({
	id,
	label: id,
	url: `https://blob/accounts/a/songs/s/${id}-play-7.m4a?sig=x`,
	duration: 10,
});

beforeAll(() => {
	vi.stubGlobal("AudioContext", FakeAudioContext);
	vi.stubGlobal(
		"fetch",
		vi.fn(async () => ({
			ok: true,
			status: 200,
			statusText: "OK",
			arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
		})),
	);
});
afterAll(() => vi.unstubAllGlobals());

async function loaded() {
	const engine = new StemEngine();
	await engine.load([src("a")], { choice: "buffered" });
	expect(engine.status).toBe("ready");
	expect(engine.duration).toBe(10);
	started = [];
	return engine;
}

describe("Play with a stretch selected and Loop on", () => {
	it("starts at the stretch's start from a playhead past its end, and stops the pass at its end", async () => {
		const engine = await loaded();
		engine.setLooping(true);
		engine.seek(8);
		engine.setLoop({ start: 2, end: 4 });
		expect(engine.position).toBe(8);
		await engine.play();
		expect(engine.position).toBe(2);
		expect(started).toHaveLength(1);
		expect(started[0]!.from).toBe(2);
		expect(started[0]!.stops).not.toBeNull();
		engine.pause();
	});
	it("starts at the stretch's start from a playhead before it", async () => {
		const engine = await loaded();
		engine.setLooping(true);
		engine.setLoop({ start: 2, end: 4 });
		engine.seek(0.5);
		await engine.play();
		expect(started[0]!.from).toBe(2);
		engine.pause();
	});
	it("starts at the playhead when it is inside the stretch", async () => {
		const engine = await loaded();
		engine.setLooping(true);
		engine.setLoop({ start: 2, end: 4 });
		engine.seek(3);
		await engine.play();
		expect(started[0]!.from).toBe(3);
		engine.pause();
	});
	it("starts at the playhead with Loop off, selection or not", async () => {
		const engine = await loaded();
		engine.setLoop({ start: 2, end: 4 });
		engine.seek(8);
		await engine.play();
		expect(started[0]!.from).toBe(8);
		expect(started[0]!.stops).toBeNull();
		engine.pause();
	});
	it("a seek while it plays goes where it was sent, outside the stretch too", async () => {
		const engine = await loaded();
		engine.setLooping(true);
		engine.setLoop({ start: 2, end: 4 });
		await engine.play();
		started = [];
		engine.seek(8);
		expect(engine.position).toBe(8);
		expect(started.at(-1)!.from).toBe(8);
		engine.pause();
	});
});

describe("a seek that lets go of the selection", () => {
	it("clears the selection and goes there", async () => {
		const engine = await loaded();
		engine.setLoop({ start: 2, end: 4 });
		engine.seek(6, { deselect: true });
		expect(engine.loop).toBeNull();
		expect(engine.position).toBe(6);
	});
	it("while a stretch loops and plays, plans once from the new spot, to the song's end", async () => {
		const engine = await loaded();
		engine.setLooping(true);
		engine.setLoop({ start: 2, end: 4 });
		await engine.play();
		started = [];
		engine.seek(6, { deselect: true });
		expect(engine.loop).toBeNull();
		expect(engine.playing).toBe(true);
		expect(started).toHaveLength(1);
		expect(started[0]!.from).toBe(6);
		engine.pause();
	});
	it("a plain seek keeps the selection", async () => {
		const engine = await loaded();
		engine.setLoop({ start: 2, end: 4 });
		engine.seek(6);
		expect(engine.loop).toEqual({ start: 2, end: 4 });
	});
});

describe("the drag that selected a stretch has ended", () => {
	it("puts the playhead at the stretch's start, so Play starts there with Loop off and plays on", async () => {
		const engine = await loaded();
		engine.seek(8);
		engine.setLoop({ start: 2, end: 4 });
		engine.goToSelection();
		expect(engine.position).toBe(2);
		expect(engine.loop).toEqual({ start: 2, end: 4 });
		await engine.play();
		expect(started[0]!.from).toBe(2);
		expect(started[0]!.stops).toBeNull();
		engine.pause();
	});
	it("while the song plays, playback goes to the stretch's start", async () => {
		const engine = await loaded();
		engine.seek(8);
		await engine.play();
		engine.setLoop({ start: 2, end: 4 });
		started = [];
		engine.goToSelection();
		expect(engine.position).toBe(2);
		expect(started.at(-1)!.from).toBe(2);
		expect(started.at(-1)!.stops).toBeNull();
		engine.pause();
	});
	it("while a stretch loops and plays, a new stretch is played round from its start", async () => {
		const engine = await loaded();
		engine.setLooping(true);
		engine.setLoop({ start: 2, end: 4 });
		await engine.play();
		engine.setLoop({ start: 6, end: 8 });
		started = [];
		engine.goToSelection();
		expect(started.at(-1)!.from).toBe(6);
		expect(started.at(-1)!.stops).not.toBeNull();
		engine.pause();
	});
	it("does nothing without a selection", async () => {
		const engine = await loaded();
		engine.seek(8);
		engine.goToSelection();
		expect(engine.position).toBe(8);
	});
});

describe("before the song is in (the rows are up and take a click or a drag while it loads)", () => {
	it("a stretch selected while loading keeps its playhead: Play starts at the stretch's start", async () => {
		const engine = new StemEngine();
		const loading = engine.load([src("a")], { choice: "buffered" });
		expect(engine.status).toBe("loading");
		engine.setLoop({ start: 2, end: 4 });
		engine.goToSelection();
		expect(engine.position).toBe(2);
		await loading;
		expect(engine.status).toBe("ready");
		expect(engine.position).toBe(2);
		expect(engine.loop).toEqual({ start: 2, end: 4 });
		started = [];
		await engine.play();
		expect(started[0]!.from).toBe(2);
		expect(started[0]!.stops).toBeNull();
		engine.pause();
	});
	it("a click on a row while loading goes there and lets go of the selection", async () => {
		const engine = new StemEngine();
		const loading = engine.load([src("a")], { choice: "buffered" });
		engine.setLoop({ start: 2, end: 4 });
		engine.seek(7, { deselect: true });
		expect(engine.position).toBe(7);
		expect(engine.loop).toBeNull();
		await loading;
		started = [];
		await engine.play();
		expect(started[0]!.from).toBe(7);
		engine.pause();
	});
	it("streamed, the worker is sent to where the playhead was put, not to the start", async () => {
		const seeks: number[] = [];
		class FakeWorker {
			onmessage: ((e: MessageEvent) => void) | null = null;
			onerror: ((e: unknown) => void) | null = null;
			postMessage(m: { type: string; seconds?: number; stems?: { id: string }[] }) {
				if (m.type === "seek") seeks.push(m.seconds ?? -1);
				if (m.type !== "load") return;
				queueMicrotask(() => {
					for (const stem of m.stems ?? [])
						this.onmessage?.({
							data: { type: "stem", id: stem.id, duration: 10, channels: 2, sampleRate: 48000 },
						} as MessageEvent);
					this.onmessage?.({ data: { type: "ready" } } as MessageEvent);
				});
			}
			terminate() {}
		}
		class FakeWorkletNode {
			port = { postMessage() {}, onmessage: null };
			connect() {}
			disconnect() {}
		}
		vi.stubGlobal("Worker", FakeWorker);
		vi.stubGlobal("AudioWorkletNode", FakeWorkletNode);
		vi.stubGlobal("AudioDecoder", class {});
		vi.stubGlobal(
			"MessageChannel",
			class {
				port1 = {};
				port2 = {};
			},
		);
		const engine = new StemEngine();
		const loading = engine.load([src("a")], { choice: "streamed" });
		expect(engine.status).toBe("loading");
		engine.setLoop({ start: 2, end: 4 });
		engine.goToSelection();
		expect(engine.position).toBe(2);
		await loading;
		expect(engine.mode).toBe("streamed");
		expect(engine.status).toBe("ready");
		expect(engine.position).toBe(2);
		expect(seeks.at(-1)).toBe(2);
	});
	it("nothing loaded and nothing loading, a seek still does nothing", () => {
		const engine = new StemEngine();
		engine.seek(5);
		expect(engine.position).toBe(0);
	});
});
