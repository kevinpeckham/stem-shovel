import type { Attachment } from "svelte/attachments";
import { REACH_DWELL_MS } from "#lib/constants/reach.js";

/**
 * An attachment that tells when a person reaches for the thing an element
 * holds, so its heavy part can wait until then (the home page's song
 * player and Dawn demo fetch no audio before it): a click anywhere inside
 * (`gesture` true: the browser will start audio from it), keyboard focus
 * arriving inside, or a mouse that stays over it for REACH_DWELL_MS. A
 * finger landing on it is not a reach, since that is how a page is
 * scrolled; a tap is, as the click it becomes. The click is heard in the
 * capture phase, before the control's own handler, so a press of Play
 * finds the load already asked for.
 */
export function reachedFor(onreach: (gesture: boolean) => void): Attachment<HTMLElement> {
	return (element) => {
		let dwell: ReturnType<typeof setTimeout> | null = null;
		const settle = () => {
			if (dwell) clearTimeout(dwell);
			dwell = null;
		};
		const click = () => onreach(true);
		const focus = () => onreach(false);
		const enter = (e: PointerEvent) => {
			if (e.pointerType !== "mouse") return;
			settle();
			dwell = setTimeout(() => onreach(false), REACH_DWELL_MS);
		};
		element.addEventListener("click", click, { capture: true });
		element.addEventListener("focusin", focus);
		element.addEventListener("pointerenter", enter);
		element.addEventListener("pointerleave", settle);
		return () => {
			settle();
			element.removeEventListener("click", click, { capture: true });
			element.removeEventListener("focusin", focus);
			element.removeEventListener("pointerenter", enter);
			element.removeEventListener("pointerleave", settle);
		};
	};
}
