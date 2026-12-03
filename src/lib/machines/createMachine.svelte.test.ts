import { cleanup, render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import MachineHost from "../../../tests/helpers/MachineHost.svelte";
import type { Machine, MachineOptions } from "./createMachine.svelte";
import type { MachineCrash, StartMachine } from "./defineMachine";

/**
 * The Svelte half of the bridge, with a stub in place of a machine: no
 * Foldkit and no Effect is loaded. The stub records what it was started
 * with and what it was sent, and the test plays the machine's part by
 * calling the listener the bridge subscribed.
 */
type Snapshot = { count: number };
type HostEvent = { _tag: string };
type Flags = { startAt: number };
type Start = StartMachine<Snapshot, HostEvent, Flags, undefined>;

const captureException = vi.hoisted(() => vi.fn());
vi.mock("@sentry/sveltekit", () => ({ captureException }));

function stubMachine() {
	const stub = {
		started: [] as Parameters<Start>[0][],
		sent: [] as HostEvent[],
		disposed: 0,
		show: null as ((snapshot: Snapshot) => void) | null,
	};
	const start: Start = (options) => {
		stub.started.push(options);
		return {
			send: (event) => stub.sent.push(event),
			subscribe: (listener) => {
				stub.show = listener;
				return () => {
					stub.show = null;
				};
			},
			dispose: () => {
				stub.disposed++;
			},
		};
	};
	return { stub, start };
}

/** Lets the promise chain of a load run out (no timers involved). */
async function settle() {
	for (let i = 0; i < 10; i++) await Promise.resolve();
}

function host(overrides: Partial<MachineOptions<Snapshot, HostEvent, Flags, undefined>> = {}) {
	const { stub, start } = stubMachine();
	const load = vi.fn(() => Promise.resolve(start));
	const onchange = vi.fn();
	let machine: Machine<Snapshot, HostEvent> | null = null;
	const result = render(MachineHost, {
		props: {
			options: {
				load,
				initial: { count: 0 },
				flags: () => ({ startAt: 3 }),
				id: "counter",
				feature: "counter",
				onchange,
				...overrides,
			},
			onmachine: (m: Machine<Snapshot, HostEvent>) => {
				machine = m;
			},
		},
	});
	if (!machine) throw new Error("the host did not create a machine");
	const created: Machine<Snapshot, HostEvent> = machine;
	return { stub, load, onchange, machine: created, unmount: result.unmount };
}

const idleCallbacks: { callback: () => void; timeout: number | undefined }[] = [];

beforeEach(() => {
	vi.useFakeTimers();
	idleCallbacks.length = 0;
	captureException.mockClear();
	vi.stubGlobal(
		"requestIdleCallback",
		vi.fn((callback: () => void, options?: { timeout?: number }) => {
			idleCallbacks.push({ callback, timeout: options?.timeout });
			return idleCallbacks.length;
		}),
	);
	vi.stubGlobal("cancelIdleCallback", vi.fn());
});
afterEach(() => {
	// Unmounted here, while the stubbed idle callbacks still exist.
	cleanup();
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe("createMachine", () => {
	test("refuses an empty id at once, since Foldkit would run nothing and say nothing", () => {
		expect(() => host({ id: "" })).toThrow(/non-empty id/);
	});

	describe('loading "idle" (the default)', () => {
		test("draws the initial snapshot and loads nothing until the browser is idle, with a deadline", async () => {
			const { machine, load, stub } = host();
			expect(machine.snapshot).toEqual({ count: 0 });
			expect(machine.status).toBe("idle");
			expect(load).not.toHaveBeenCalled();
			expect(idleCallbacks).toHaveLength(1);
			expect(idleCallbacks[0].timeout).toBeGreaterThan(0);

			idleCallbacks[0].callback();
			expect(machine.status).toBe("loading");
			await settle();
			expect(machine.status).toBe("running");
			expect(stub.started).toHaveLength(1);
			expect(stub.started[0].flags).toEqual({ startAt: 3 });
			expect(stub.started[0].container.id).toBe("counter-machine");
		});

		test("where the browser has no requestIdleCallback, a timer stands in", async () => {
			vi.stubGlobal("requestIdleCallback", undefined);
			const { machine, load } = host();
			expect(load).not.toHaveBeenCalled();
			await vi.advanceTimersByTimeAsync(1000);
			expect(load).toHaveBeenCalledOnce();
			await settle();
			expect(machine.status).toBe("running");
		});

		test("the first event loads at once, and every event sent before the start is replayed in order", async () => {
			const { machine, load, stub } = host();
			machine.send({ _tag: "First" });
			expect(load).toHaveBeenCalledOnce();
			expect(machine.status).toBe("loading");
			machine.send({ _tag: "Second" });
			await settle();
			expect(stub.sent).toEqual([{ _tag: "First" }, { _tag: "Second" }]);
			machine.send({ _tag: "Third" });
			expect(stub.sent.at(-1)).toEqual({ _tag: "Third" });
			// The idle load that was pending loads nothing more.
			idleCallbacks[0].callback();
			await settle();
			expect(load).toHaveBeenCalledOnce();
		});
	});

	describe('loading "first-event"', () => {
		test("loads nothing on mount or when idle, only on the first event, which is then replayed", async () => {
			const { machine, load, stub } = host({ loadOn: "first-event" });
			expect(idleCallbacks).toHaveLength(0);
			await vi.advanceTimersByTimeAsync(60_000);
			expect(load).not.toHaveBeenCalled();
			expect(machine.status).toBe("idle");

			machine.send({ _tag: "Pressed" });
			expect(load).toHaveBeenCalledOnce();
			await settle();
			expect(stub.sent).toEqual([{ _tag: "Pressed" }]);
		});

		test("an event sent with { load: false } waits without loading, and goes in before the one that loads", async () => {
			const { machine, load, stub } = host({ loadOn: "first-event" });
			machine.send({ _tag: "Quiet" }, { load: false });
			expect(load).not.toHaveBeenCalled();
			machine.send({ _tag: "Pressed" });
			await settle();
			expect(stub.sent).toEqual([{ _tag: "Quiet" }, { _tag: "Pressed" }]);
		});
	});

	describe("while events wait for the machine", () => {
		const whileWaiting = (initial: Snapshot, waiting: readonly HostEvent[]): Snapshot => ({
			count: initial.count - waiting.length,
		});

		test("draws what whileWaiting makes of them, then the machine's own snapshot once it runs", async () => {
			let arrive: (start: Start) => void = () => {};
			const { stub, start } = stubMachine();
			const { machine, onchange } = host({
				loadOn: "first-event",
				load: () => new Promise<Start>((resolve) => (arrive = resolve)),
				whileWaiting,
			});
			expect(machine.snapshot).toEqual({ count: 0 });

			machine.send({ _tag: "Pressed" });
			expect(machine.status).toBe("loading");
			expect(machine.snapshot).toEqual({ count: -1 });
			machine.send({ _tag: "Pressed" });
			expect(machine.snapshot).toEqual({ count: -2 });
			// A stand-in drawing is not a change of the machine's snapshot.
			expect(onchange).not.toHaveBeenCalled();

			// Started, the events replayed, but nothing heard from the machine yet: the stand-in
			// stays up, or the page would flash back to the initial drawing in between.
			arrive(start);
			await settle();
			expect(machine.status).toBe("running");
			expect(stub.sent).toHaveLength(2);
			expect(machine.snapshot).toEqual({ count: -2 });
			stub.show?.({ count: 7 });
			expect(machine.snapshot).toEqual({ count: 7 });
		});

		test("a machine that fails to load goes back to the initial snapshot", async () => {
			const { machine } = host({
				loadOn: "first-event",
				load: () => Promise.reject(new Error("offline")),
				whileWaiting,
			});
			machine.send({ _tag: "Pressed" });
			expect(machine.snapshot).toEqual({ count: -1 });
			await settle();
			expect(machine.status).toBe("crashed");
			expect(machine.snapshot).toEqual({ count: 0 });
		});

		test("without whileWaiting the initial snapshot stays up", () => {
			const { machine } = host({ loadOn: "first-event" });
			machine.send({ _tag: "Pressed" });
			expect(machine.snapshot).toEqual({ count: 0 });
		});
	});

	describe("preload", () => {
		test("fetches the machine with no event, once, and starts it", async () => {
			const { machine, load, stub } = host({ loadOn: "first-event" });
			machine.preload();
			machine.preload();
			expect(load).toHaveBeenCalledOnce();
			await settle();
			expect(machine.status).toBe("running");
			expect(stub.sent).toEqual([]);
		});

		test("after the component is gone, fetches nothing", () => {
			const { machine, load, unmount } = host({ loadOn: "first-event" });
			unmount();
			machine.preload();
			expect(load).not.toHaveBeenCalled();
		});
	});

	test("draws what the machine sends, and tells onchange the snapshot before it", async () => {
		const { machine, stub, onchange } = host();
		machine.send({ _tag: "Go" });
		await settle();
		stub.show?.({ count: 7 });
		expect(machine.snapshot).toEqual({ count: 7 });
		expect(onchange).toHaveBeenLastCalledWith({ count: 7 }, { count: 0 });
	});

	test("unmounting disposes of the machine and goes back to the initial snapshot; later events load nothing", async () => {
		const { machine, stub, onchange, unmount, load } = host();
		machine.send({ _tag: "Go" });
		await settle();
		stub.show?.({ count: 7 });
		unmount();
		expect(stub.disposed).toBe(1);
		expect(machine.status).toBe("stopped");
		expect(machine.snapshot).toEqual({ count: 0 });
		expect(onchange).toHaveBeenLastCalledWith({ count: 0 }, { count: 7 });
		machine.send({ _tag: "Late" });
		expect(stub.sent).toEqual([{ _tag: "Go" }]);
		expect(load).toHaveBeenCalledOnce();
	});

	test("unmounting before the idle load cancels it; unmounting mid-load starts nothing", async () => {
		const first = host();
		first.unmount();
		expect(cancelIdleCallback).toHaveBeenCalledWith(1);

		const second = host();
		second.machine.send({ _tag: "Go" });
		second.unmount();
		await settle();
		expect(second.stub.started).toHaveLength(0);
		expect(second.machine.status).toBe("stopped");
	});

	test("a crash goes back to the initial snapshot, drops later events, and reports to Sentry with the Model and the Message", async () => {
		const { machine, stub } = host();
		machine.send({ _tag: "Go" });
		await settle();
		stub.show?.({ count: 9 });
		const crash: MachineCrash = {
			error: new Error("boom"),
			model: '{"count":9}',
			message: '{"_tag":"Go"}',
		};
		stub.started[0].reportCrash(crash);
		expect(machine.status).toBe("crashed");
		expect(machine.snapshot).toEqual({ count: 0 });
		machine.send({ _tag: "After" });
		expect(stub.sent).toEqual([{ _tag: "Go" }]);
		await settle();
		expect(captureException).toHaveBeenCalledExactlyOnceWith(crash.error, {
			tags: { feature: "counter" },
			extra: { model: '{"count":9}', message: '{"_tag":"Go"}' },
		});
	});

	test("a machine that will not load or start is a crash too, reported once", async () => {
		const failed = host({ load: () => Promise.reject(new Error("chunk missing")) });
		failed.machine.send({ _tag: "Go" });
		await settle();
		expect(failed.machine.status).toBe("crashed");
		await settle();
		expect(captureException).toHaveBeenCalledOnce();
		expect(captureException.mock.calls[0][0]).toEqual(new Error("chunk missing"));
	});
});
