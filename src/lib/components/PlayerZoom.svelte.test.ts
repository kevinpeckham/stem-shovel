import { TimeView } from "#lib/audio/timeView.svelte.js";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test } from "vite-plus/test";
import PlayerZoom from "./PlayerZoom.svelte";

/** A 200 s song over 800 px lanes: fit is 4 px a second. */
function measured() {
	const time = new TimeView(() => 200);
	time.width = 800;
	return time;
}

beforeEach(() => localStorage.clear());

describe("PlayerZoom", () => {
	test("at fit: zoom in only; zoom out and Fit have nothing to do", () => {
		render(PlayerZoom, { props: { time: measured(), position: 0 } });
		expect(screen.getByRole("button", { name: "Zoom in" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Zoom out" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Fit the whole song" })).toBeDisabled();
	});
	test("zoom in steps by 1.5 around the playhead; Fit goes back to the whole song", async () => {
		const user = userEvent.setup();
		const time = measured();
		render(PlayerZoom, { props: { time, position: 100 } });
		await user.click(screen.getByRole("button", { name: "Zoom in" }));
		expect(time.pxPerSecond).toBe(6);
		expect(time.window!.start).toBeCloseTo(100 - 400 / 6);
		expect(screen.getByRole("button", { name: "Zoom out" })).toBeEnabled();
		await user.click(screen.getByRole("button", { name: "Zoom in" }));
		await user.click(screen.getByRole("button", { name: "Zoom out" }));
		expect(time.pxPerSecond).toBeCloseTo(6);
		await user.click(screen.getByRole("button", { name: "Fit the whole song" }));
		expect(time.window).toBeNull();
		expect(screen.getByRole("button", { name: "Fit the whole song" })).toBeDisabled();
	});
	test("before the lanes are measured, nothing is enabled", () => {
		render(PlayerZoom, { props: { time: new TimeView(() => 200), position: 0 } });
		for (const b of screen.getAllByRole("button")) expect(b).toBeDisabled();
	});
});
