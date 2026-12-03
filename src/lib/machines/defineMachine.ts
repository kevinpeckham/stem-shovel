import { Effect, type Layer, Option, type Schema, Stream } from "effect";
import { type ManagedResource, Port, Runtime, Subscription, type Update } from "foldkit";
import type { Html, HtmlBuilder } from "foldkit/html";

/**
 * The Foldkit half of the bridge between a machine (a Foldkit program with
 * no view) and the Svelte component that draws it; the Svelte half is
 * createMachine.svelte.ts. A machine declares its Model, Messages, `init`
 * and `update` as any Foldkit program does, plus what is about the host:
 *
 *   Snapshot + toSnapshot      what of the Model the component draws, as plain data
 *   HostEvent + fromHostEvent  what the component may tell the machine
 *   withLive                   what the machine builds, once per start, around
 *                              the live objects the host hands in (an audio
 *                              node's getter): they cannot be in a Model or
 *                              cross a Port
 *
 * and gets back a `start` function, the only thing the Svelte half imports
 * (dynamically, in the browser). The two Ports and two Subscriptions that
 * carry snapshots out and events in are made here, once, for every machine:
 * the snapshot goes out through a Subscription whose dependency is the
 * snapshot itself, so Foldkit sends it only when it differs.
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
	/** Where Foldkit runs: never shown, but it needs a non-empty `id`. */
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

/** What a machine builds around the host's live objects when it starts. */
interface LiveParts<Model, Message, Resources, ResourceServices> {
	managedResources?: ManagedResource.ManagedResources<Model, Message, ResourceServices>;
	resources?: Layer.Layer<Resources>;
	/** A crashed runtime releases no managed resource: what to close by hand (an open microphone). */
	onCrash?: () => void;
}

interface MachineDefinition<
	Model,
	Message,
	Flags,
	Snapshot,
	HostEvent,
	Live,
	Resources,
	ResourceServices,
> {
	Model: Schema.Codec<Model, unknown, unknown, unknown>;
	/** For the devtools: what they may send, checked against it. */
	Message: Schema.Codec<Message, unknown, unknown, unknown>;
	Flags: Schema.Codec<Flags, unknown, never, never>;
	/** Plain data, its own encoded form: it crosses a Port. */
	Snapshot: Schema.Codec<Snapshot, Snapshot>;
	HostEvent: Schema.Codec<HostEvent, HostEvent>;
	init: (flags: Flags) => Update.Return<Model, Message, Resources | ResourceServices>;
	update: (
		model: Model,
		message: Message,
	) => Update.Return<Model, Message, Resources | ResourceServices>;
	toSnapshot: (model: Model) => Snapshot;
	fromHostEvent: (event: HostEvent) => Message;
	subscriptions?: Subscription.Subscriptions<Model, Message, Resources | ResourceServices>;
	withLive?: (live: Live | undefined) => LiveParts<Model, Message, Resources, ResourceServices>;
}

type MachinePorts<Snapshot, HostEvent> = Readonly<{
	inbound: Readonly<{ hostEvent: Port.Inbound<HostEvent, HostEvent> }>;
	outbound: Readonly<{ snapshot: Port.Outbound<Snapshot, Snapshot> }>;
}>;

const toJson = (value: unknown): string => {
	try {
		return JSON.stringify(value) ?? "null";
	} catch {
		return '"(not serializable)"';
	}
};

const noView = <Model, Message>(_model: Model, h: HtmlBuilder<Message>): Html => h.empty;

export const defineMachine = <
	Model,
	Message extends { _tag: string },
	Flags,
	Snapshot,
	HostEvent,
	Live = undefined,
	Resources = never,
	ResourceServices = never,
>(
	definition: MachineDefinition<
		Model,
		Message,
		Flags,
		Snapshot,
		HostEvent,
		Live,
		Resources,
		ResourceServices
	>,
): StartMachine<Snapshot, HostEvent, Flags, Live> => {
	const ports: MachinePorts<Snapshot, HostEvent> = {
		inbound: { hostEvent: Port.inbound(definition.HostEvent) },
		outbound: { snapshot: Port.outbound(definition.Snapshot) },
	};

	const bridge = Subscription.make<Model, Message>()((entry) => ({
		machineSnapshot: entry(
			{ snapshot: definition.Snapshot },
			{
				modelToDependencies: (model) => ({ snapshot: definition.toSnapshot(model) }),
				dependenciesToStream: ({ snapshot }) =>
					Stream.drain(Stream.fromEffect(Port.emit(ports.outbound.snapshot, snapshot))),
			},
		),
		machineHostEvents: Port.subscriptionEntry(ports.inbound.hostEvent, definition.fromHostEvent),
	}));

	return ({ container, flags, live, reportCrash }) => {
		if (container.id === "") {
			// NOTE: Foldkit logs one line and runs nothing for a container with no id, in production
			// too, and neither throws nor reports a crash.
			throw new Error("A machine's container needs a non-empty id.");
		}
		const parts = definition.withLive?.(live) ?? {};
		const program = Runtime.makeElement<
			Model,
			Message,
			Flags,
			Resources,
			ResourceServices,
			MachinePorts<Snapshot, HostEvent>
		>({
			Model: definition.Model,
			Flags: definition.Flags,
			flags: Effect.succeed(flags),
			init: definition.init,
			update: definition.update,
			view: noView,
			subscriptions: { ...definition.subscriptions, ...bridge },
			managedResources: parts.managedResources,
			resources: parts.resources,
			ports,
			container,
			crash: {
				report: (context) => {
					try {
						reportCrash({
							error: context.error,
							model: toJson(context.model),
							message: toJson(Option.getOrNull(context.message)),
						});
					} finally {
						parts.onCrash?.();
					}
				},
			},
			devTools: { Message: definition.Message },
		});
		const handle = Runtime.embed(program);
		return {
			send: (event) => void handle.ports.hostEvent.send(event),
			subscribe: (listener) => handle.ports.snapshot.subscribe(listener),
			dispose: handle.dispose,
		};
	};
};
