// @vitest-environment jsdom
import { beforeEach, describe, expect, test } from "vite-plus/test";
import {
	DEFAULT_TUNER_PREFERENCES,
	loadTunerPreferences,
	saveTunerPreferences,
} from "./tunerPreferences";

const KEY = "stemshovel.tuner";

describe("the tuner's preferences", () => {
	beforeEach(() => localStorage.clear());

	test("with nothing saved: the default tuning, A4 at 440 and no input chosen", () => {
		expect(loadTunerPreferences()).toEqual({ tuningId: "standard", a4: 440, input: null });
		expect(DEFAULT_TUNER_PREFERENCES.input).toBeNull();
	});

	test("what is saved is what is loaded, the chosen input with its name", () => {
		const saved = { tuningId: "bass", a4: 442, input: { id: "abc", label: "Scarlett 2i2" } };
		saveTunerPreferences(saved);
		expect(loadTunerPreferences()).toEqual(saved);
	});

	test("a save from before the input could be chosen loads with no input chosen", () => {
		localStorage.setItem(KEY, JSON.stringify({ tuningId: "bass", a4: 442 }));
		expect(loadTunerPreferences()).toEqual({ tuningId: "bass", a4: 442, input: null });
	});

	test("an input that is not an id and a name is no choice, and an A4 out of range is 440", () => {
		for (const input of [
			"abc",
			7,
			{},
			{ id: "", label: "x" },
			{ id: "abc" },
			{ id: 1, label: 2 },
		]) {
			localStorage.setItem(KEY, JSON.stringify({ tuningId: "bass", a4: 900, input }));
			expect(loadTunerPreferences(), JSON.stringify(input)).toEqual({
				tuningId: "bass",
				a4: 440,
				input: null,
			});
		}
	});

	test("a store that cannot be read gives the defaults", () => {
		localStorage.setItem(KEY, "{not json");
		expect(loadTunerPreferences()).toEqual(DEFAULT_TUNER_PREFERENCES);
	});
});
