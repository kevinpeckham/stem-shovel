import type { TunerPreferences } from "#lib/utils/tunerPreferences.js";
import type { HostEvent, Snapshot } from "./machine.js";

/**
 * The tuner's first drawing: off, with the person's saved tuning and A4.
 * A module of its own with nothing of Effect or Effect UI in it (the import
 * above is a type), because the server draws from it and the machine is
 * loaded in the browser only. A Story test holds the machine's `init` to it.
 * The same goes for what is drawn while events wait for the machine.
 */
export function offSnapshot(preferences: TunerPreferences): Snapshot {
	return {
		running: false,
		starting: false,
		error: null,
		level: 0,
		frequency: null,
		needle: 0,
		tuningId: preferences.tuningId,
		a4: preferences.a4,
		spoken: null,
		waiting: false,
		input: preferences.input,
		inputs: [],
		hearing: null,
	};
}

/** Whether the tuner will be starting once the machine has taken `events`, and whether it was switched off by hand. */
function startAsked(events: readonly HostEvent[]): boolean {
	let starting = false;
	let manuallyOff = false;
	for (const event of events) {
		if (event._tag === "PressedPower" || event._tag === "RequestedStart") starting = true;
		else if (event._tag === "EnteredPage") starting ||= !manuallyOff;
		else if (event._tag === "RequestedStop") {
			starting = false;
			manuallyOff ||= event.isManual;
		}
	}
	return starting;
}

/**
 * What the tuner draws while its machine is still on its way and events
 * wait for it: starting, as soon as one of them asks for a start that no
 * later one takes back, so a press is acknowledged at once (the script can
 * take seconds on a slow connection). The little of the machine's `update`
 * this repeats is held to it by a Story test.
 */
export function waitingSnapshot(initial: Snapshot, waiting: readonly HostEvent[]): Snapshot {
	return startAsked(waiting) ? { ...initial, starting: true } : initial;
}
