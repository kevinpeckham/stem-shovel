import type { Attachment } from "svelte/attachments";
import { laneSwipeStart, type LaneSwipe } from "./laneSwipeStart";

/**
 * A finger on the stem player's zoomed lanes (docs/stem-engine.md "Zoom"),
 * as an attachment for the element around them: a sideways drag that
 * starts on a lane (an element marked `data-lane`, the waveforms) pans the
 * view with the waveform under the finger (`laneSwipeStart`), as a
 * trackpad's sideways swipe does through the wheel. An up or down drag is
 * the browser's, to scroll the page (the lanes say `touch-action: pan-y`,
 * and the browser then cancels the pointer), and a tap still seeks: only
 * the click a pan may end with is stopped. Nothing at fit (`view()` is
 * null) or for a mouse, whose drag selects a stretch.
 */
export function laneSwipe(
	view: () => { start: number } | null,
	time: { scale: number | null; pan(start: number): void },
): Attachment<HTMLElement> {
	return (el) => {
		let swipe: (LaneSwipe & { pointerId: number }) | null = null;
		let swiped = false;
		const down = (e: PointerEvent): void => {
			swiped = false;
			const shown = view();
			if (e.pointerType !== "touch" || !shown) return;
			if (!(e.target as HTMLElement).closest("[data-lane]")) return;
			swipe = {
				pointerId: e.pointerId,
				x: e.clientX,
				y: e.clientY,
				start: shown.start,
				panning: false,
			};
		};
		const move = (e: PointerEvent): void => {
			if (!swipe || e.pointerId !== swipe.pointerId || !time.scale) return;
			const start = laneSwipeStart(swipe, e.clientX, e.clientY, time.scale);
			if (start === null) return;
			swipe.panning = true;
			time.pan(start);
		};
		const up = (e: PointerEvent): void => {
			if (!swipe || e.pointerId !== swipe.pointerId) return;
			swiped = swipe.panning;
			swipe = null;
		};
		const click = (e: MouseEvent): void => {
			if (!swiped) return;
			swiped = false;
			e.stopPropagation();
			e.preventDefault();
		};
		el.addEventListener("pointerdown", down);
		el.addEventListener("pointermove", move);
		el.addEventListener("pointerup", up);
		el.addEventListener("pointercancel", up);
		el.addEventListener("click", click, true);
		return () => {
			el.removeEventListener("pointerdown", down);
			el.removeEventListener("pointermove", move);
			el.removeEventListener("pointerup", up);
			el.removeEventListener("pointercancel", up);
			el.removeEventListener("click", click, true);
		};
	};
}
