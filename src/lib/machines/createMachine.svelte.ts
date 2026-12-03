import { onMount } from "svelte";
import type { MachineCrash, RunningMachine, StartMachine } from "./defineMachine.js";

/**
 * The Svelte half of the bridge: runs a machine (a Foldkit program with no
 * view, src/lib/machines/<tool>/machine.ts) for the component that draws
 * it. Call it once, while the component is being set up:
 *
 *   const machine = createMachine({ load, initial, flags, live, id, feature });
 *   machine.snapshot   what to draw (reactive): `initial` until the machine runs, and again
 *                      once it has stopped or crashed
 *   machine.status     "idle" | "loading" | "running" | "crashed" | "stopped"
 *   machine.send(e)    what the person did; kept and replayed in order until the machine runs
 *
 * The machine's module is loaded in the browser only, through `load` (a
 * dynamic import), so Effect and Foldkit stay out of the page's server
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
	/** Live objects for the machine (an audio node's getter): they cannot cross a Port, so they go in here. */
	live?: Live;
	/** Unique on the page (`$props.id()`): Foldkit runs nothing in a container without one. */
	id: string;
	/** Names the tool on a crash report. */
	feature: string;
	/** Defaults to "idle". */
	loadOn?: LoadPolicy;
	/** Called after each change of snapshot, with the one before it (on teardown or a crash too, with `initial` as the next). */
	onchange?: (next: Snapshot, previous: Snapshot) => void;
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
		const Sentry = await import("@sentry/sveltekit");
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
	/** Sent before the machine runs, in order. */
	let waiting: HostEvent[] = [];
	let mounted = false;
	/** An event asked for a load before the component had mounted. */
	let loadWanted = false;
	let cancelIdle = () => {};
	let unsubscribe = () => {};

	function show(next: Snapshot) {
		const previous = snapshot;
		snapshot = next;
		options.onchange?.(next, previous);
	}

	function crash(report: MachineCrash) {
		status = "crashed";
		unsubscribe();
		// Disposed after the crash report has returned: Foldkit is still inside it.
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
		for (const event of waiting.splice(0)) running.send(event);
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
			if (snapshot !== options.initial) show(options.initial);
		};
	});

	return {
		get snapshot() {
			return snapshot;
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
			waiting.push(event);
			if (!wantsLoad) return;
			if (mounted) load();
			else loadWanted = true;
		},
	};
}
