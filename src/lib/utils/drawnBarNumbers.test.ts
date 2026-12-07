import { describe, expect, test } from "vite-plus/test";
import { drawnBarNumbers } from "./drawnBarNumbers";

describe("drawnBarNumbers", () => {
	test("played when the chart's element carries the mode", () => {
		expect(drawnBarNumbers('<barmark-chart theme="light" bar-numbers="played"><template>…')).toBe(
			"played",
		);
		expect(
			drawnBarNumbers('<barmark-score verovio-url="/e.mjs" bar-numbers="played" columns="row">'),
		).toBe("played");
	});
	test("null for written numbers, numbers off, old typography and nothing", () => {
		expect(drawnBarNumbers('<barmark-chart theme="light"><template>…')).toBeNull();
		expect(drawnBarNumbers('<barmark-chart bar-numbers="off">')).toBeNull();
		expect(drawnBarNumbers("<p>D A G</p>")).toBeNull();
		expect(drawnBarNumbers("")).toBeNull();
	});
	test("reads the element's own tag only, never the chart's text", () => {
		expect(
			drawnBarNumbers('<barmark-chart theme="light"><p>bar-numbers="played"</p></barmark-chart>'),
		).toBeNull();
	});
});
