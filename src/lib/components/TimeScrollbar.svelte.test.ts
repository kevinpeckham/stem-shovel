import { TimeView } from "#lib/audio/timeView.svelte.js";
import { fireEvent, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { flushSync } from "svelte";
import { beforeEach, describe, expect, test } from "vite-plus/test";
import TimeScrollbar from "./TimeScrollbar.svelte";

/** A 200 s song over 800 px lanes, zoomed to 8 px a second: 100 s in view. */
function zoomed() {
	const time = new TimeView(() => 200);
	time.width = 800;
	time.pxPerSecond = 8;
	return time;
}
/** The strip spans 800 px from x = 100. */
function rect(el: HTMLElement) {
	el.getBoundingClientRect = () =>
		({ left: 100, width: 800, top: 0, height: 12, right: 900, bottom: 12 }) as DOMRect;
	return el;
}

beforeEach(() => localStorage.clear());

describe("TimeScrollbar", () => {
	test("at fit there is no scroll bar", () => {
		render(TimeScrollbar, { props: { time: new TimeView(() => 200), position: 0 } });
		expect(screen.queryByRole("slider")).toBeNull();
	});
	test("zoomed: a thumb as wide as the view, where the view is, and a mark at the playhead", () => {
		const time = zoomed();
		time.start = 50;
		render(TimeScrollbar, { props: { time, position: 20 } });
		const bar = screen.getByRole("slider", { name: "Scroll the stems' timeline" });
		expect(bar).toHaveAttribute("aria-valuenow", "50");
		const thumb = bar.querySelector("[data-thumb]") as HTMLElement;
		expect(thumb.style.left).toBe("25%");
		expect(thumb.style.width).toBe("50%");
		expect((bar.querySelector("[data-playhead]") as HTMLElement).style.left).toBe("10%");
	});
	test("dragging the thumb pans the view by the song's seconds under the drag, and holds the following", async () => {
		const time = zoomed();
		render(TimeScrollbar, { props: { time, position: 0 } });
		const bar = rect(screen.getByRole("slider"));
		const thumb = bar.querySelector("[data-thumb]") as HTMLElement;
		thumb.setPointerCapture = () => {};
		await fireEvent.pointerDown(thumb, { pointerId: 1, button: 0, clientX: 200 });
		await fireEvent.pointerMove(thumb, { pointerId: 1, clientX: 400 }); // 200 px of 800: 50 s
		expect(time.window!.start).toBe(50);
		expect(time.following).toBe(false);
		await fireEvent.pointerUp(thumb, { pointerId: 1 });
	});
	test("a press on the strip beside the thumb centers the view there", async () => {
		const time = zoomed();
		render(TimeScrollbar, { props: { time, position: 0 } });
		const bar = rect(screen.getByRole("slider"));
		await fireEvent.pointerDown(bar, { pointerId: 1, button: 0, clientX: 800 }); // 700 of 800 px: 175 s
		expect(time.window).toEqual({ start: 100, end: 200 }); // centered at 175, kept inside the song
	});
	test("the arrow keys move a tenth of the view, Page keys a view, Home and End the ends", async () => {
		const user = userEvent.setup();
		const time = zoomed();
		render(TimeScrollbar, { props: { time, position: 0 } });
		screen.getByRole("slider").focus();
		await user.keyboard("{ArrowRight}");
		expect(time.window!.start).toBe(10);
		await user.keyboard("{PageDown}");
		expect(time.window!.start).toBe(100);
		await user.keyboard("{Home}");
		expect(time.window!.start).toBe(0);
		await user.keyboard("{End}");
		flushSync();
		expect(time.window!.start).toBe(100);
	});
});
