// @vitest-environment jsdom
import { Context, Effect, Layer, Schema, Stream } from "effect";
import { Component, Subscription, UiSchema } from "effect/ui";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import {
	type MachineCrash,
	type RunningMachine,
	type TraceUpdate,
	defineMachine,
} from "./defineMachine";

/**
 * The Effect UI half of the bridge, run for real (Effect UI in jsdom) on a
 * machine of two numbers: a count the host sees, and a tally of presses it
 * does not. While it runs it holds something from the host's live objects,
 * as the tuner holds the microphone.
 */
const Model = Schema.Struct({ count: Schema.Number, presses: Schema.Number });
type Model = typeof Model.Type;

const Snapshot = Schema.Struct({ count: Schema.Number });
type Snapshot = typeof Snapshot.Type;

const HostEvent = UiSchema.TaggedEnum({
	PressedAdd: {},
	/** Counted, but the count is unchanged: the snapshot is the same. */
	PressedNothing: {},
	PressedBreak: {},
});
type HostEvent = typeof HostEvent.Type;

const Message = UiSchema.TaggedEnum({ ReceivedHostEvent: { event: HostEvent } });
type Message = typeof Message.Type;

const Flags = Schema.Struct({ startAt: Schema.Number });
type Flags = typeof Flags.Type;

/** What the host's live objects become: a label, held while the counter runs. */
class Held extends Context.Service<Held, { readonly label: string }>()("test/Held") {}
const closed: string[] = [];

const Counter = Component.define({
	name: "Counter",
	props: Flags,
	model: Model,
	message: Message,
	restore: false,
});

const update = ($: Component.Update<Model, Message, never, Flags>, message: Message) =>
	HostEvent.match(message.event, {
		PressedAdd: () => $.evolve({ count: (count) => count + 1, presses: (presses) => presses + 1 }),
		PressedNothing: () => $.evolve({ presses: (presses) => presses + 1 }),
		PressedBreak: (): Model => {
			throw new Error("broken on purpose");
		},
	});

const holding = Stream.unwrap(
	Effect.gen(function* () {
		const held = yield* Held;
		yield* Effect.acquireRelease(Effect.void, () => Effect.sync(() => closed.push(held.label)));
		return Stream.never;
	}),
);

const logic = (trace: TraceUpdate) =>
	Counter.logic({
		init: ($) => ({ count: $.props.startAt, presses: 0 }),
		update: trace(update),
		subscriptions: () => [Subscription.make("held", holding)],
	});

const live = vi.fn((live: { label: string } | undefined) =>
	Layer.succeed(Held, { label: live?.label ?? "none" }),
);

const startCounter = defineMachine({
	logic,
	Snapshot,
	HostEvent,
	toSnapshot: (model: Model): Snapshot => ({ count: model.count }),
	fromHostEvent: (event: HostEvent) => Message.ReceivedHostEvent({ event }),
	live,
});

let running: RunningMachine<Snapshot, HostEvent> | null = null;
const crashes: MachineCrash[] = [];

function start() {
	const container = document.createElement("div");
	const seen: Snapshot[] = [];
	running = startCounter({
		container,
		flags: { startAt: 3 },
		live: { label: "the host's" },
		reportCrash: (crash) => crashes.push(crash),
	});
	running.subscribe((snapshot) => seen.push(snapshot));
	return seen;
}

afterEach(() => {
	running?.dispose();
	running = null;
	crashes.length = 0;
	closed.length = 0;
	live.mockClear();
	vi.restoreAllMocks();
});

describe("defineMachine", () => {
	test("needs no id on its container: Effect UI asks for none", async () => {
		const seen = start();
		await vi.waitFor(() => expect(seen).toEqual([{ count: 3 }]));
	});

	test("sends the first snapshot, then one for each change the host can see", async () => {
		const seen = start();
		await vi.waitFor(() => expect(seen).toEqual([{ count: 3 }]));
		running?.send(HostEvent.PressedAdd());
		await vi.waitFor(() => expect(seen).toEqual([{ count: 3 }, { count: 4 }]));
		running?.send(HostEvent.PressedNothing());
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(seen).toEqual([{ count: 3 }, { count: 4 }]);
	});

	test("a burst of events in one task comes out as the latest snapshot, not every step", async () => {
		const seen = start();
		await vi.waitFor(() => expect(seen).toHaveLength(1));
		running?.send(HostEvent.PressedAdd());
		running?.send(HostEvent.PressedAdd());
		await vi.waitFor(() => expect(seen.at(-1)).toEqual({ count: 5 }));
		expect(seen).toEqual([{ count: 3 }, { count: 5 }]);
	});

	test("refuses and logs an event its Schema cannot decode, and runs on", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		const seen = start();
		await vi.waitFor(() => expect(seen).toHaveLength(1));
		running?.send({ _tag: "PressedSomethingElse" } as unknown as HostEvent);
		running?.send(null as unknown as HostEvent);
		expect(warn).toHaveBeenCalledTimes(2);
		expect(String(warn.mock.calls[0][0])).toMatch(/refused an event/);
		running?.send(HostEvent.PressedAdd());
		await vi.waitFor(() => expect(seen).toEqual([{ count: 3 }, { count: 4 }]));
		expect(crashes).toEqual([]);
	});

	test("builds the services from the host's live objects once per start", () => {
		start();
		expect(live).toHaveBeenCalledExactlyOnceWith({ label: "the host's" });
	});

	test("after dispose, nothing more is sent either way, and what it held is closed", async () => {
		const seen = start();
		await vi.waitFor(() => expect(seen).toHaveLength(1));
		expect(closed).toEqual([]);
		running?.dispose();
		running?.send(HostEvent.PressedAdd());
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(seen).toEqual([{ count: 3 }]);
		expect(closed).toEqual(["the host's"]);
	});

	test("a crash reports the error, the Model and the Message as JSON, and the runtime closes what the machine holds", async () => {
		const seen = start();
		await vi.waitFor(() => expect(seen).toHaveLength(1));
		running?.send(HostEvent.PressedAdd());
		running?.send(HostEvent.PressedBreak());
		await vi.waitFor(() => expect(crashes).toHaveLength(1));
		expect(crashes[0].error.message).toBe("broken on purpose");
		expect(JSON.parse(crashes[0].model)).toEqual({ count: 4, presses: 1 });
		expect(JSON.parse(crashes[0].message)).toEqual({
			_tag: "ReceivedHostEvent",
			event: { _tag: "PressedBreak" },
		});
		expect(closed).toEqual(["the host's"]);
	});
});
