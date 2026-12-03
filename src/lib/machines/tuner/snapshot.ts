import type { TunerPreferences } from "#lib/utils/tunerPreferences.js";
import type { Snapshot } from "./machine.js";

/**
 * The tuner's first drawing: off, with the person's saved tuning and A4.
 * A module of its own with nothing of Effect or Foldkit in it (the import
 * above is a type), because the server draws from it and the machine is
 * loaded in the browser only. A Story test holds the machine's `init` to it.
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
	};
}
