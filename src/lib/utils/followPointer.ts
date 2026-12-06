/**
 * Follows one pointer from a press until it lifts or is cancelled, from the
 * window rather than from the element pressed: `move` for each of its
 * moves, `end` once. A handler on the element alone depends on pointer
 * capture, and a browser releases capture when the element is moved in
 * the page, which a keyed list does to the very row being dragged down
 * it (FINDINGS.md, 2026-12-06): the moves and the lift then land on
 * whatever is under the pointer, and the drag never ends. Listens in the
 * capture phase, so a handler further down that stops the event cannot
 * hide it. Returns a function that stops following without calling `end`.
 */
export function followPointer(
	pointerId: number,
	on: { move: (e: PointerEvent) => void; end: () => void },
	page: Pick<EventTarget, "addEventListener" | "removeEventListener"> = window,
): () => void {
	// The object form: Node's EventTarget does not remove a capturing listener given a bare `true`.
	const capturing = { capture: true };
	const move = (e: Event) => {
		if ((e as PointerEvent).pointerId === pointerId) on.move(e as PointerEvent);
	};
	const end = (e: Event) => {
		if ((e as PointerEvent).pointerId !== pointerId) return;
		stop();
		on.end();
	};
	function stop() {
		page.removeEventListener("pointermove", move, capturing);
		page.removeEventListener("pointerup", end, capturing);
		page.removeEventListener("pointercancel", end, capturing);
	}
	page.addEventListener("pointermove", move, capturing);
	page.addEventListener("pointerup", end, capturing);
	page.addEventListener("pointercancel", end, capturing);
	return stop;
}
