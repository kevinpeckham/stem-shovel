import { fireEvent, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, test, vi } from "vite-plus/test";
import Waveform from "./Waveform.svelte";

// jsdom has no 2D context (and logs "not implemented" for every call): the
// attachment bails on a null context, so the drawing is out of scope here.
beforeAll(() => {
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => null);
});

/** The slider spans 200 px from x = 100, so clientX 150 is a quarter of the way in. */
function rect(el: HTMLElement) {
	el.getBoundingClientRect = () =>
		({ left: 100, width: 200, top: 0, height: 56, right: 300, bottom: 56 }) as DOMRect;
	return el;
}

const peaks = [0.1, 0.5, 0.9, 0.2];

describe("Waveform", () => {
	test("is a slider named for the stem, with the progress as its value and the playhead", () => {
		render(Waveform, { props: { peaks, progress: 0.254, label: "Drums" } });
		const slider = screen.getByRole("slider", { name: "Drums position" });
		expect(slider).toHaveAttribute("aria-valuemin", "0");
		expect(slider).toHaveAttribute("aria-valuemax", "100");
		expect(slider).toHaveAttribute("aria-valuenow", "25");
		const playhead = slider.querySelector("div.pointer-events-none") as HTMLElement;
		expect(playhead.style.left).toBe("25.4%");
	});

	test("dimmed draws the canvas faint", () => {
		const { unmount } = render(Waveform, { props: { peaks, progress: 0, label: "Drums" } });
		expect(document.querySelector("canvas")).toHaveClass("opacity-90");
		unmount();
		render(Waveform, { props: { peaks, progress: 0, label: "Drums", dimmed: true } });
		expect(document.querySelector("canvas")).toHaveClass("opacity-20");
	});

	test("a click seeks to the fraction under the pointer, clamped to 0..1, and says it was a click", async () => {
		const onseek = vi.fn();
		render(Waveform, { props: { peaks, progress: 0, label: "Drums", onseek } });
		const slider = rect(screen.getByRole("slider"));
		await fireEvent.click(slider, { clientX: 150 });
		expect(onseek).toHaveBeenLastCalledWith(0.25, "click");
		await fireEvent.click(slider, { clientX: 20 });
		expect(onseek).toHaveBeenLastCalledWith(0, "click");
		await fireEvent.click(slider, { clientX: 900 });
		expect(onseek).toHaveBeenLastCalledWith(1, "click");
		expect(onseek).toHaveBeenCalledTimes(3);
	});

	test("⌘-click, Ctrl-click and a right click open the context at the position instead of seeking", async () => {
		const onseek = vi.fn();
		const oncontext = vi.fn();
		render(Waveform, { props: { peaks, progress: 0, label: "Drums", onseek, oncontext } });
		const slider = rect(screen.getByRole("slider"));
		await fireEvent.click(slider, { clientX: 200, clientY: 30, metaKey: true });
		expect(oncontext).toHaveBeenLastCalledWith(0.5, 200, 30);
		await fireEvent.click(slider, { clientX: 250, clientY: 10, ctrlKey: true });
		expect(oncontext).toHaveBeenLastCalledWith(0.75, 250, 10);
		const contextmenu = new MouseEvent("contextmenu", {
			clientX: 120,
			clientY: 40,
			bubbles: true,
			cancelable: true,
		});
		await fireEvent(slider, contextmenu);
		expect(oncontext).toHaveBeenLastCalledWith(0.1, 120, 40);
		expect(contextmenu.defaultPrevented).toBe(true);
		expect(onseek).not.toHaveBeenCalled();
	});

	test("without oncontext a ⌘-click seeks and a right click is left to the browser", async () => {
		const onseek = vi.fn();
		render(Waveform, { props: { peaks, progress: 0, label: "Drums", onseek } });
		const slider = rect(screen.getByRole("slider"));
		await fireEvent.click(slider, { clientX: 200, metaKey: true });
		expect(onseek).toHaveBeenCalledWith(0.5, "click");
		const contextmenu = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
		await fireEvent(slider, contextmenu);
		expect(contextmenu.defaultPrevented).toBe(false);
	});

	test("arrow keys nudge by 2 % (clamped), Home and End jump, each said to be a key; other keys do nothing", async () => {
		const user = userEvent.setup();
		const onseek = vi.fn();
		const { rerender } = render(Waveform, {
			props: { peaks, progress: 0.5, label: "Drums", onseek },
		});
		const slider = screen.getByRole("slider");
		slider.focus();
		await user.keyboard("{ArrowRight}");
		expect(onseek).toHaveBeenLastCalledWith(0.52, "key");
		await user.keyboard("{ArrowLeft}");
		expect(onseek).toHaveBeenLastCalledWith(0.48, "key");
		await user.keyboard("{Home}");
		expect(onseek).toHaveBeenLastCalledWith(0, "key");
		await user.keyboard("{End}");
		expect(onseek).toHaveBeenLastCalledWith(1, "key");
		await user.keyboard("{ArrowDown}x");
		expect(onseek).toHaveBeenCalledTimes(4);
		await rerender({ progress: 0.99 });
		await user.keyboard("{ArrowRight}");
		expect(onseek).toHaveBeenLastCalledWith(1, "key");
		await rerender({ progress: 0.01 });
		await user.keyboard("{ArrowLeft}");
		expect(onseek).toHaveBeenLastCalledWith(0, "key");
	});

	test("the selected stretch is a band over the bars", () => {
		render(Waveform, {
			props: { peaks, progress: 0, label: "Drums", range: { from: 0.25, to: 0.5 } },
		});
		const band = document.querySelector("[data-range]") as HTMLElement;
		expect(band.style.left).toBe("25%");
		expect(band.style.width).toBe("25%");
	});

	test("a drag across the bars selects a stretch in order, and the click after it does not seek", async () => {
		const onseek = vi.fn();
		const onrange = vi.fn();
		render(Waveform, { props: { peaks, progress: 0, label: "Drums", onseek, onrange } });
		const slider = rect(screen.getByRole("slider"));
		slider.setPointerCapture = () => {};
		await fireEvent.pointerDown(slider, { pointerId: 1, button: 0, clientX: 250 });
		await fireEvent.pointerMove(slider, { pointerId: 1, clientX: 252 });
		expect(onrange).not.toHaveBeenCalled();
		await fireEvent.pointerMove(slider, { pointerId: 1, clientX: 150 });
		expect(onrange).toHaveBeenLastCalledWith(0.25, 0.75);
		await fireEvent.pointerUp(slider, { pointerId: 1 });
		await fireEvent.click(slider, { clientX: 150 });
		expect(onseek).not.toHaveBeenCalled();
		// A plain click afterwards seeks as ever.
		await fireEvent.pointerDown(slider, { pointerId: 2, button: 0, clientX: 150 });
		await fireEvent.pointerUp(slider, { pointerId: 2 });
		await fireEvent.click(slider, { clientX: 150 });
		expect(onseek).toHaveBeenCalledWith(0.25, "click");
	});

	test("the release that ends a selecting drag is told once; a plain click's release is not", async () => {
		const onrange = vi.fn();
		const onrangeend = vi.fn();
		render(Waveform, { props: { peaks, progress: 0, label: "Drums", onrange, onrangeend } });
		const slider = rect(screen.getByRole("slider"));
		slider.setPointerCapture = () => {};
		await fireEvent.pointerDown(slider, { pointerId: 1, button: 0, clientX: 150 });
		await fireEvent.pointerMove(slider, { pointerId: 1, clientX: 250 });
		expect(onrangeend).not.toHaveBeenCalled();
		await fireEvent.pointerUp(slider, { pointerId: 1 });
		expect(onrangeend).toHaveBeenCalledTimes(1);
		await fireEvent.pointerDown(slider, { pointerId: 2, button: 0, clientX: 150 });
		await fireEvent.pointerUp(slider, { pointerId: 2 });
		expect(onrangeend).toHaveBeenCalledTimes(1);
	});

	test("a finger's selection ends with no click, so a tap after it still seeks, zoomed in too", async () => {
		const onseek = vi.fn();
		const onrange = vi.fn();
		const { rerender } = render(Waveform, {
			props: { peaks, progress: 0, label: "Drums", onseek, onrange },
		});
		const slider = rect(screen.getByRole("slider"));
		slider.setPointerCapture = () => {};
		const touch = { button: 0, pointerType: "touch" };
		await fireEvent.pointerDown(slider, { pointerId: 1, clientX: 250, ...touch });
		await fireEvent.pointerMove(slider, { pointerId: 1, clientX: 150, ...touch });
		await fireEvent.pointerUp(slider, { pointerId: 1, ...touch });
		expect(onrange).toHaveBeenCalled();
		// The browser sends no click after a touch drag. Zoomed in, the next touch is a tap.
		await rerender({ view: { from: 0, to: 0.5 } });
		await fireEvent.pointerDown(slider, { pointerId: 2, clientX: 200, ...touch });
		await fireEvent.pointerUp(slider, { pointerId: 2, ...touch });
		await fireEvent.click(slider, { clientX: 200 });
		expect(onseek).toHaveBeenCalledWith(0.25, "click");
	});

	describe("zoomed in (a view of the song)", () => {
		// The lane shows the song from half way to three quarters.
		const view = { from: 0.5, to: 0.75 };

		test("the playhead and the band sit where their seconds are in the view; outside it they are clipped", () => {
			render(Waveform, {
				props: { peaks, progress: 0.625, label: "Drums", view, range: { from: 0.25, to: 0.625 } },
			});
			const slider = screen.getByRole("slider");
			expect(slider).toHaveClass("overflow-hidden");
			expect(slider).toHaveAttribute("aria-valuenow", "63"); // the song's position, not the lane's
			const playhead = slider.querySelector(
				"div.pointer-events-none:not([data-range])",
			) as HTMLElement;
			expect(playhead.style.left).toBe("50%");
			const band = slider.querySelector("[data-range]") as HTMLElement;
			expect(band.style.left).toBe("-100%");
			expect(band.style.width).toBe("150%");
		});

		test("a click seeks to the song's fraction under the pointer", async () => {
			const onseek = vi.fn();
			render(Waveform, { props: { peaks, progress: 0, label: "Drums", view, onseek } });
			const slider = rect(screen.getByRole("slider"));
			await fireEvent.click(slider, { clientX: 150 }); // a quarter of the lane
			expect(onseek).toHaveBeenLastCalledWith(0.5625, "click");
		});

		test("a finger's drag selects nothing: zoomed, a sideways swipe is the player's, to pan the view", async () => {
			const onrange = vi.fn();
			render(Waveform, { props: { peaks, progress: 0, label: "Drums", view, onrange } });
			const slider = screen.getByRole("slider", { name: "Drums position" });
			slider.getBoundingClientRect = () => ({ left: 0, width: 400 }) as DOMRect;
			await fireEvent.pointerDown(slider, {
				pointerId: 1,
				button: 0,
				clientX: 200,
				pointerType: "touch",
			});
			await fireEvent.pointerMove(slider, { pointerId: 1, clientX: 100, pointerType: "touch" });
			expect(onrange).not.toHaveBeenCalled();
			// The lane says so to the browser too: it scrolls the page on an up or down drag and leaves a sideways one alone.
			expect(slider).toHaveClass("[touch-action:pan-y]");
			expect(slider).toHaveAttribute("data-lane");
		});
		test("the menu at the pointer and a drag's selection are in the song's fractions too", async () => {
			const oncontext = vi.fn();
			const onrange = vi.fn();
			render(Waveform, { props: { peaks, progress: 0, label: "Drums", view, oncontext, onrange } });
			const slider = rect(screen.getByRole("slider"));
			slider.setPointerCapture = () => {};
			await fireEvent.click(slider, { clientX: 300, clientY: 5, metaKey: true });
			expect(oncontext).toHaveBeenLastCalledWith(0.75, 300, 5);
			await fireEvent.pointerDown(slider, { pointerId: 1, button: 0, clientX: 200 });
			await fireEvent.pointerMove(slider, { pointerId: 1, clientX: 100 });
			expect(onrange).toHaveBeenLastCalledWith(0.5, 0.625);
		});
	});
});
