import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { amp } from "./amp.svelte";
import { drumMachine } from "./drumMachine.svelte";
import { metronome } from "./metronome.svelte";
import { piano } from "./piano.svelte";

/**
 * Dawn and the looper build the instruments' graphs in their own context and
 * close it when they go. An instrument that kept it played into a closed
 * context: no sound, the playhead still, a console full of warnings (Kevin,
 * 2027-01-02: the home page's drums after a visit to Dawn). Each lets go of
 * the context as it closes, and its next start makes one of its own.
 */
class FakeContext extends EventTarget {
	state = "running";
	currentTime = 0;
	sampleRate = 44_100;
	destination = {};
	constructor() {
		super();
		made.push(this);
		// Every create… method answers with a node whose params and methods all exist.
		return new Proxy(this, {
			get: (target, key) => {
				if (typeof key === "string" && key.startsWith("create"))
					return key === "createBuffer"
						? (_c: number, length: number) => ({
								getChannelData: () => new Float32Array(length),
								copyToChannel: () => {},
							})
						: () => fakeNode();
				const value = Reflect.get(target, key, target) as unknown;
				return typeof value === "function" ? (value.bind(target) as unknown) : value;
			},
		});
	}
	async resume() {}
	async suspend() {}
	async close() {
		this.state = "closed";
		this.dispatchEvent(new Event("statechange"));
	}
}
let made: FakeContext[] = [];
function fakeNode(): unknown {
	const known = new Map<PropertyKey, unknown>();
	return new Proxy(() => fakeNode(), {
		get(_t, key) {
			if (key === Symbol.toPrimitive) return () => 0;
			if (key === "then") return undefined;
			if (!known.has(key)) known.set(key, fakeNode());
			return known.get(key);
		},
		set(_t, key, value) {
			known.set(key, value);
			return true;
		},
	});
}
const host = () => new FakeContext() as unknown as AudioContext;

beforeEach(() => {
	made = [];
	vi.useFakeTimers();
	vi.stubGlobal("AudioContext", FakeContext);
	vi.stubGlobal("fetch", () => Promise.reject(new Error("no network")));
});
afterEach(() => {
	metronome.stop();
	drumMachine.stop();
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe("a host's context closing", () => {
	test("the metronome starts again on a context of its own", async () => {
		const ctx = host();
		metronome.hostContext(ctx);
		await metronome.start();
		await ctx.close();
		expect(metronome.running).toBe(false);
		await metronome.start();
		expect(made).toHaveLength(2);
	});

	test("the drum machine's next graph is on a context of its own", async () => {
		const ctx = host();
		drumMachine.hostContext(ctx);
		drumMachine.output();
		expect(made).toHaveLength(1);
		await ctx.close();
		drumMachine.output();
		expect(made).toHaveLength(2);
	});

	test("the piano's next graph is on a context of its own, and its switch is off", async () => {
		const ctx = host();
		piano.hostContext(ctx);
		expect(piano.on).toBe(true);
		await ctx.close();
		expect(piano.on).toBe(false);
		piano.output();
		expect(made).toHaveLength(2);
	});

	test("the amp forgets it", async () => {
		const ctx = host();
		amp.hostContext(ctx);
		expect(amp.context).toBe(ctx);
		await ctx.close();
		expect(amp.context).toBeNull();
	});

	test("one that closes after another host took over changes nothing", async () => {
		const first = host();
		const second = host();
		drumMachine.hostContext(first);
		drumMachine.hostContext(second);
		drumMachine.output();
		await first.close();
		drumMachine.output();
		expect(made).toHaveLength(2);
		await second.close();
	});
});
