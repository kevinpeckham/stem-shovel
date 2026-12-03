// @vitest-environment jsdom
import { Schema } from "effect";
import type { Update } from "foldkit";
import { defineMessageUnion } from "foldkit/message";
import { defineTaggedUnion } from "foldkit/schema";
import { modifyFields } from "foldkit/struct";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { type MachineCrash, type RunningMachine, defineMachine } from "./defineMachine";

/**
 * The Foldkit half of the bridge, run for real (Foldkit and Effect in
 * jsdom) on a machine of two numbers: a count the host sees, and a tally of
 * presses it does not.
 */
const Model = Schema.Struct({ count: Schema.Number, presses: Schema.Number });
type Model = typeof Model.Type;

const Snapshot = Schema.Struct({ count: Schema.Number });
type Snapshot = typeof Snapshot.Type;

const HostEvent = defineTaggedUnion({
	PressedAdd: {},
	/** Counted, but the count is unchanged: the snapshot is the same. */
	PressedNothing: {},
	PressedBreak: {},
});
type HostEvent = typeof HostEvent.Type;

const Message = defineMessageUnion({ ReceivedHostEvent: { event: HostEvent } });
type Message = typeof Message.Type;

const Flags = Schema.Struct({ startAt: Schema.Number });

const update = (model: Model, message: Message) =>
	HostEvent.match<Update.Return<Model, Message>>(message.event, {
		PressedAdd: () => ({
			model: modifyFields(model, {
				count: (count) => count + 1,
				presses: (presses) => presses + 1,
			}),
		}),
		PressedNothing: () => ({ model: modifyFields(model, { presses: (presses) => presses + 1 }) }),
		PressedBreak: () => {
			throw new Error("broken on purpose");
		},
	});

const withLive = vi.fn((live: { label: string } | undefined) => ({
	onCrash: () => closed.push(live?.label ?? "none"),
}));
const closed: string[] = [];

const startCounter = defineMachine({
	Model,
	Message,
	Flags,
	Snapshot,
	HostEvent,
	init: (flags) => ({ model: { count: flags.startAt, presses: 0 } }),
	update,
	toSnapshot: (model) => ({ count: model.count }),
	fromHostEvent: (event) => Message.ReceivedHostEvent({ event }),
	withLive,
});

let running: RunningMachine<Snapshot, HostEvent> | null = null;
const crashes: MachineCrash[] = [];

function start(id = "counter-machine") {
	const container = document.createElement("div");
	container.id = id;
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
	withLive.mockClear();
});

describe("defineMachine", () => {
	test("refuses a container with no id before Foldkit starts, since Foldkit would run nothing and say nothing", () => {
		expect(() => start("")).toThrow(/non-empty id/);
		expect(withLive).not.toHaveBeenCalled();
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

	test("hands the host's live objects to the machine once per start", () => {
		start();
		expect(withLive).toHaveBeenCalledExactlyOnceWith({ label: "the host's" });
	});

	test("after dispose, nothing more is sent either way", async () => {
		const seen = start();
		await vi.waitFor(() => expect(seen).toHaveLength(1));
		running?.dispose();
		running?.send(HostEvent.PressedAdd());
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(seen).toEqual([{ count: 3 }]);
	});

	test("a crash reports the error, the Model and the Message as JSON, and closes what the machine holds", async () => {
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
