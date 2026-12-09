import { Cause, Effect, Exit, Layer, Schema, Scope } from "effect";
import { type Component, Renderer } from "effect/ui";

/**
 * The Effect UI half of the bridge between a machine (an Effect UI component
 * with no view: `Component.define(...).logic(...)`) and the Svelte component
 * that draws it; the Svelte half is createMachine.svelte.ts. A machine
 * declares its logic as any Effect UI component does (its props are the
 * flags), plus what is about the host:
 *
 *   Snapshot + toSnapshot      what of the Model the component draws, as plain data
 *   HostEvent + fromHostEvent  what the component may tell the machine
 *   live                       the services the machine's Subscriptions and
 *                              Commands need, built once per start around the
 *                              live objects the host hands in (an audio node's
 *                              getter): they cannot be in a Model
 *
 * and gets back a `start` function, the only thing the Svelte half imports
 * (dynamically, in the browser). It mounts the logic on a host that draws
 * nothing, in a Scope of its own: events go in through the root's `send`,
 * decoded first; the snapshot goes out after each flush (the host's
 * `commit`), only when it differs; closing the Scope ends every
 * Subscription, and with it whatever the machine holds (the microphone).
 */

/** What a crashed machine hands the host. */
export interface MachineCrash {
	error: Error;
	/** The Model as it was, as JSON. */
	model: string;
	/** The Message being handled, as JSON ("null" when the crash was not in `update`). */
	message: string;
}

interface StartOptions<Flags, Live> {
	/** Where the machine is mounted: never shown, and nothing is drawn in it. */
	container: HTMLElement;
	flags: Flags;
	live: Live | undefined;
	reportCrash: (crash: MachineCrash) => void;
}

/** A started machine, as the host sees it. */
export interface RunningMachine<Snapshot, HostEvent> {
	send: (event: HostEvent) => void;
	/** The first snapshot arrives soon after the start, then each later one that differs. */
	subscribe: (listener: (snapshot: Snapshot) => void) => () => void;
	dispose: () => void;
}

/** What a machine's module exports for the Svelte half. */
export type StartMachine<Snapshot, HostEvent, Flags, Live> = (
	options: StartOptions<Flags, Live>,
) => RunningMachine<Snapshot, HostEvent>;

/**
 * Wraps a machine's `update` so the bridge knows the Model and Message of a crash in it
 * (Effect UI reports a failure's Cause only). The machine passes it to `.logic`'s `update`.
 */
export type TraceUpdate = <Update extends (...args: never[]) => unknown>(update: Update) => Update;

/** The logic as a machine builds it, with no trace for its Story tests and one per start for the bridge. */
type MakeLogic<Model, Message, Flags, R> = (
	trace: TraceUpdate,
) => Component.Logic<string, Flags, Model, Message, never, R>;

interface MachineDefinition<Model, Message, Flags, Snapshot, HostEvent, Live, R> {
	logic: MakeLogic<Model, Message, Flags, R>;
	/** Plain data: compared with the last one sent, by this Schema's equivalence. */
	Snapshot: Schema.Codec<Snapshot, Snapshot>;
	/** Each event from the host is decoded with it; one that does not decode is refused and logged. */
	HostEvent: Schema.Codec<HostEvent, unknown>;
	toSnapshot: (model: Model) => Snapshot;
	fromHostEvent: (event: HostEvent) => Message;
	live: (live: Live | undefined) => Layer.Layer<R>;
}

/** Leaves `update` as it is: for a machine's Story tests. */
export const untraced: TraceUpdate = (update) => update;

const toJson = (value: unknown): string => {
	try {
		return JSON.stringify(value) ?? "null";
	} catch {
		return '"(not serializable)"';
	}
};

/** A host with nothing to draw on: a machine's logic has no view, so only `commit` is ever of use. */
type Node = { parent: Node | undefined };
const nothingDrawn = (commit: () => void): Renderer.Host<Node> => ({
	createElement: () => ({ parent: undefined }),
	createText: () => ({ parent: undefined }),
	setText: () => {},
	setAttr: () => {},
	setProp: () => {},
	insertBefore: (parent, node) => {
		node.parent = parent;
	},
	remove: (node) => {
		node.parent = undefined;
	},
	parentOf: (node) => node.parent,
	nextOf: () => undefined,
	setEvents: () => {},
	elements: "any",
	controlled: new Set(),
	runsMounts: false,
	commit,
});

const errorOf = (cause: Cause.Cause<unknown>): Error => {
	const error = Cause.squash(cause);
	return error instanceof Error ? error : new Error(Cause.pretty(cause));
};

export const defineMachine = <
	Model,
	Message,
	Flags,
	Snapshot,
	HostEvent,
	Live = undefined,
	R = never,
>(
	definition: MachineDefinition<Model, Message, Flags, Snapshot, HostEvent, Live, R>,
): StartMachine<Snapshot, HostEvent, Flags, Live> => {
	const isSameSnapshot = Schema.toEquivalence(definition.Snapshot);
	const decodeHostEvent = Schema.decodeUnknownExit(definition.HostEvent);

	return ({ container, flags, live, reportCrash }) => {
		const listeners = new Set<(snapshot: Snapshot) => void>();
		let root: Renderer.Root<Model, Message, Flags> | undefined;
		let sent: Snapshot | undefined;
		let lastModel: Model | undefined;
		/** The `update` running now: still set after it returns only when it threw. */
		let handling: { model: unknown; message: unknown } | undefined;
		let isPublishing = false;
		let isOver = false;

		/** After each flush: the snapshot of the Model, sent once the task is done, and only when it differs. */
		const publish = () => {
			isPublishing = false;
			const model = root?.model();
			if (isOver || model === undefined) return;
			lastModel = model;
			const next = definition.toSnapshot(model);
			if (sent !== undefined && isSameSnapshot(sent, next)) return;
			sent = next;
			for (const listener of listeners) listener(next);
		};
		const commit = () => {
			if (isPublishing) return;
			isPublishing = true;
			queueMicrotask(publish);
		};

		const trace: TraceUpdate = (update) =>
			((...args: Parameters<typeof update>) => {
				const [$, message]: readonly unknown[] = args;
				handling = { model: ($ as { readonly model: unknown }).model, message };
				const next = update(...args);
				handling = undefined;
				return next;
			}) as typeof update;

		const crash = (cause: Cause.Cause<unknown>) => {
			if (isOver) return;
			isOver = true;
			const during = handling;
			handling = undefined;
			reportCrash({
				error: errorOf(cause),
				model: toJson(during ? during.model : (lastModel ?? null)),
				message: toJson(during ? during.message : null),
			});
		};

		const scope = Effect.runSync(Scope.make());
		// `flags` is a plain value, never an Effect; TypeScript cannot know that of a type parameter.
		const props = flags as Component.PropsInput<Flags, never, never>;
		// NOTE: over type parameters (not concrete Schemas) `mount`'s requirements come out as
		// `unknown`; with the tuner's own types they are exactly these.
		const mount = Renderer.mount(definition.logic(trace), props, container, {
			// Shown in place of a failed root: here, nothing; it is the one place a failure reaches.
			fallback: (failure, h) => {
				crash(failure.cause);
				return h.text("");
			},
		}) as Effect.Effect<
			Renderer.Root<Model, Message, Flags>,
			never,
			R | Renderer.Renderer | Scope.Scope
		>;
		const mounted = Effect.runSyncExit(
			mount.pipe(
				Effect.provide(Layer.merge(Renderer.layer(nothingDrawn(commit)), definition.live(live))),
				Scope.provide(scope),
			),
		);
		if (Exit.isFailure(mounted)) {
			Effect.runFork(Scope.close(scope, Exit.void));
			throw errorOf(mounted.cause);
		}
		root = mounted.value;

		return {
			send: (event) => {
				if (isOver) return;
				const decoded = decodeHostEvent(event);
				if (Exit.isFailure(decoded)) {
					console.warn(
						"A machine refused an event it cannot read.",
						event,
						Cause.pretty(decoded.cause),
					);
					return;
				}
				root?.send(definition.fromHostEvent(decoded.value));
			},
			subscribe: (listener) => {
				listeners.add(listener);
				return () => void listeners.delete(listener);
			},
			dispose: () => {
				isOver = true;
				listeners.clear();
				Effect.runFork(Scope.close(scope, Exit.void));
			},
		};
	};
};
