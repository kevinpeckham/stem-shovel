import { onMount } from "svelte";
import type { MachineCrash, RunningMachine, StartMachine } from "./defineMachine.js";

/**
 * The Svelte half of the bridge: runs a machine (an Effect UI component
 * with no view, src/lib/machines/<tool>/machine.ts) for the component that
 * draws it. Call it once, while the component is being set up:
 *
 *   const machine = createMachine({ load, initial, flags, live, id, feature });
 *   machine.snapshot   what to draw (reactive): `initial` until the machine runs, and again
 *                      once it has stopped or crashed
 *   machine.status     "idle" | "loading" | "running" | "crashed" | "stopped"
 *   machine.send(e)    what the person did; kept and replayed in order until the machine runs
 *   machine.preload()  fetch and start the machine now, with no event (a page calls it as the
 *                      tool scrolls into view, so the first press finds it in)
 *
 * The machine's module is loaded in the browser only, through `load` (a
 * dynamic import), so Effect and Effect UI stay out of the page's server
 * chunk and the server draws `initial`. When it loads is `loadOn`: once the
 * browser is idle after the page has drawn ("idle", the default), or only
 * when the first event is sent ("first-event", for a tool that is one of
 * several things on a page). Either way the first event loads it at once.
 * No $effect: the start is `onMount`, and its teardown is the dispose.
 */

/**
 * - `idle`: created, nothing loaded yet (the server's state too)
 * - `loading`: the machine's script is on its way
 * - `running`: started; events go straight to it
 * - `crashed`: it failed to load, to start or to run: the component shows `initial` and
 *   events are dropped (reported to Sentry)
 * - `stopped`: the component is gone and the machine disposed of
 */
export type MachineStatus = "idle" | "loading" | "running" | "crashed" | "stopped";

/** When the machine's script is loaded: see the module's comment. */
type LoadPolicy = "idle" | "first-event";

export interface MachineOptions<Snapshot, HostEvent, Flags, Live> {
	/** `() => import("#lib/machines/<tool>/machine.js").then((m) => m.start<Tool>)`. */
	load: () => Promise<StartMachine<Snapshot, HostEvent, Flags, Live>>;
	/** What the server draws, and what the page shows until the machine runs. */
	initial: Snapshot;
	/** Read once, when the machine starts. */
	flags: () => Flags;
	/** Live objects for the machine (an audio node's getter): they cannot be in a Model, so they go in here, and the machine builds its services around them. */
	live?: Live;
	/** Unique on the page (`$props.id()`): it names the machine's container. Effect UI asks for no id (Foldkit did); an empty one is still refused. */
	id: string;
	/** Names the tool on a crash report. */
	feature: string;
	/** Defaults to "idle". */
	loadOn?: LoadPolicy;
	/** Called after each change of snapshot, with the one before it (on teardown or a crash too, with `initial` as the next). */
	onchange?: (next: Snapshot, previous: Snapshot) => void;
	/**
	 * What to draw while events wait for a machine that has not started: `initial` with whatever
	 * the person must see at once (a press acknowledged). Pure, and outside the machine's module,
	 * which is not loaded yet; a test holds it to the machine's `update`. Not a change of
	 * snapshot: `onchange` is not called for it.
	 */
	whileWaiting?: (initial: Snapshot, waiting: readonly HostEvent[]) => Snapshot;
}

export interface Machine<Snapshot, HostEvent> {
	readonly snapshot: Snapshot;
	readonly status: MachineStatus;
	/**
	 * Tells the machine; until it runs, the event waits in order. `load: false` waits without
	 * starting a load (an event that changes nothing for a machine that is not running yet, like
	 * a host's stop), so it alone never fetches the script.
	 */
	send: (event: HostEvent, options?: { load?: boolean }) => void;
	/** Fetches and starts the machine now if it has not been asked for yet; sends it nothing. */
	preload: () => void;
}

/** How long an idle load may wait for the browser to be idle. */
const IDLE_DEADLINE_MS = 2000;
/** Where the browser has no requestIdleCallback (Safari before 26): after the page has drawn. */
const IDLE_FALLBACK_MS = 200;

/** Runs `callback` once the browser is idle, and returns the cancel. */
function whenIdle(callback: () => void): () => void {
	if (typeof requestIdleCallback === "function") {
		const handle = requestIdleCallback(callback, { timeout: IDLE_DEADLINE_MS });
		return () => cancelIdleCallback(handle);
	}
	const handle = setTimeout(callback, IDLE_FALLBACK_MS);
	return () => clearTimeout(handle);
}

/** A machine that would not load or start, as a crash with no Model. */
function failure(error: unknown): MachineCrash {
	return {
		error: error instanceof Error ? error : new Error(String(error)),
		model: "null",
		message: "null",
	};
}

/** A crash goes to Sentry from the browser only, tagged with the tool, with the Model and the Message that broke it. */
async function reportToSentry(feature: string, crash: MachineCrash): Promise<void> {
	try {
		const Sentry = await import("#lib/utils/sentryBrowser.js");
		Sentry.captureException(crash.error, {
			tags: { feature },
			extra: { model: crash.model, message: crash.message },
		});
	} catch {
		// no Sentry here
	}
}

export function createMachine<Snapshot, HostEvent, Flags, Live = undefined>(
	options: MachineOptions<Snapshot, HostEvent, Flags, Live>,
): Machine<Snapshot, HostEvent> {
	if (options.id === "") throw new Error("A machine needs a non-empty id.");
	let snapshot = $state.raw(options.initial);
	let status = $state<MachineStatus>("idle");
	let running: RunningMachine<Snapshot, HostEvent> | null = null;
	/** Sent before the machine runs, in order (replaced, never changed in place: it is drawn from). */
	let waiting = $state.raw<readonly HostEvent[]>([]);
	/** The stand-in last drawn for waiting events, kept from the machine's start until it first speaks, so the page does not flash back to `initial` in between. */
	let standIn = $state.raw<Snapshot | null>(null);
	/** What the component draws: the machine's snapshot, or a stand-in while events wait for it. */
	const drawn = $derived(
		options.whileWaiting && waiting.length > 0
			? options.whileWaiting(options.initial, waiting)
			: (standIn ?? snapshot),
	);
	let mounted = false;
	/** An event asked for a load before the component had mounted. */
	let loadWanted = false;
	let cancelIdle = () => {};
	let unsubscribe = () => {};

	function show(next: Snapshot) {
		const previous = snapshot;
		standIn = null;
		snapshot = next;
		options.onchange?.(next, previous);
	}

	function crash(report: MachineCrash) {
		status = "crashed";
		unsubscribe();
		// Disposed after the crash report has returned: the runtime is still inside it (the failed root's fallback).
		const crashed = running;
		queueMicrotask(() => crashed?.dispose());
		running = null;
		waiting = [];
		show(options.initial);
		void reportToSentry(options.feature, report);
	}

	function begin(startMachine: StartMachine<Snapshot, HostEvent, Flags, Live>) {
		// Unmounted or crashed while the script was on its way: nothing to start.
		if (status !== "loading") return;
		const container = document.createElement("div");
		container.id = `${options.id}-machine`;
		try {
			running = startMachine({
				container,
				flags: options.flags(),
				live: options.live,
				reportCrash: crash,
			});
		} catch (error) {
			crash(failure(error));
			return;
		}
		unsubscribe = running.subscribe(show);
		status = "running";
		const kept = waiting;
		if (options.whileWaiting && kept.length > 0)
			standIn = options.whileWaiting(options.initial, kept);
		waiting = [];
		for (const event of kept) running.send(event);
	}

	/** Asks for the machine now, or as soon as the component has mounted. */
	function want() {
		if (mounted) load();
		else loadWanted = true;
	}

	function load() {
		if (status !== "idle") return;
		cancelIdle();
		status = "loading";
		options.load().then(begin, (error: unknown) => {
			if (status !== "loading") return;
			crash(failure(error));
		});
	}

	onMount(() => {
		mounted = true;
		if (loadWanted) load();
		else if ((options.loadOn ?? "idle") === "idle") cancelIdle = whenIdle(load);
		return () => {
			cancelIdle();
			unsubscribe();
			running?.dispose();
			running = null;
			waiting = [];
			if (status !== "crashed") status = "stopped";
			standIn = null;
			if (snapshot !== options.initial) show(options.initial);
		};
	});

	return {
		get snapshot() {
			return drawn;
		},
		get status() {
			return status;
		},
		send(event, { load: wantsLoad = true } = {}) {
			if (running) {
				running.send(event);
				return;
			}
			if (status !== "idle" && status !== "loading") return;
			waiting = [...waiting, event];
			if (wantsLoad) want();
		},
		preload() {
			if (status === "idle") want();
		},
	};
}
