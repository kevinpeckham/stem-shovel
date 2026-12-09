import { DEFAULT_TUNING_ID } from "#lib/constants/tunings.js";

/** The tuner's choices, remembered per browser: which tuning, the reference pitch of A4, and the input chosen by hand. */
const KEY = "stemshovel.tuner";

/** An audio input as the browser lists it: its device id and its name. */
export interface TunerInputDevice {
	id: string;
	label: string;
}

export interface TunerPreferences {
	tuningId: string;
	a4: number;
	/** The input chosen by hand, kept with its name so it can be shown before the browser lists any; null for automatic. */
	input: TunerInputDevice | null;
}

export const DEFAULT_TUNER_PREFERENCES: TunerPreferences = {
	tuningId: DEFAULT_TUNING_ID,
	a4: 440,
	input: null,
};

/** A saved input, when it is an id and a name; anything else is no choice. */
function inputOf(saved: unknown): TunerInputDevice | null {
	const { id, label } = (saved ?? {}) as Partial<Record<string, unknown>>;
	return typeof id === "string" && id !== "" && typeof label === "string" ? { id, label } : null;
}

export function loadTunerPreferences(): TunerPreferences {
	try {
		const raw = localStorage.getItem(KEY);
		if (!raw) return { ...DEFAULT_TUNER_PREFERENCES };
		const p = JSON.parse(raw) as Partial<Record<string, unknown>>;
		const a4 = typeof p.a4 === "number" && p.a4 >= 400 && p.a4 <= 480 ? p.a4 : 440;
		return {
			tuningId: typeof p.tuningId === "string" ? p.tuningId : DEFAULT_TUNING_ID,
			a4,
			input: inputOf(p.input),
		};
	} catch {
		return { ...DEFAULT_TUNER_PREFERENCES };
	}
}

export function saveTunerPreferences(p: TunerPreferences): void {
	try {
		localStorage.setItem(KEY, JSON.stringify(p));
	} catch {
		// Private mode or a full store: the choice lasts for this page only.
	}
}
