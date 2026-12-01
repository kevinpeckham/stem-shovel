import { describe, expect, test, vi } from "vite-plus/test";
import { laneSwipe } from "./laneSwipe";

/** An element that keeps its listeners, so the test can send it events. */
function fakeElement() {
	const listeners = new Map<string, (e: unknown) => void>();
	return {
		el: {
			addEventListener: (type: string, fn: (e: unknown) => void, capture?: boolean) =>
				void listeners.set(capture ? `${type}:capture` : type, fn),
			removeEventListener: (type: string, _fn: unknown, capture?: boolean) =>
				void listeners.delete(capture ? `${type}:capture` : type),
		} as unknown as HTMLElement,
		send: (type: string, event: object) => listeners.get(type)?.(event),
		listeners,
	};
}
const onLane = { closest: (selector: string) => (selector === "[data-lane]" ? {} : null) };
const offLane = { closest: () => null };
const touch = (x: number, y = 300, target: object = onLane) => ({
	pointerType: "touch",
	pointerId: 7,
	clientX: x,
	clientY: y,
	target,
});
/** The lanes zoomed in at 50 px a second, the view starting at 60 s. */
function zoomed() {
	const time = { scale: 50 as number | null, pan: vi.fn() };
	const dom = fakeElement();
	const detach = laneSwipe(() => ({ start: 60 }), time)(dom.el);
	return { time, ...dom, detach };
}

describe("laneSwipe", () => {
	test("a finger dragged sideways over a lane pans the view under it", () => {
		const { time, send } = zoomed();
		send("pointerdown", touch(200));
		send("pointermove", touch(196));
		expect(time.pan).not.toHaveBeenCalled();
		send("pointermove", touch(100));
		expect(time.pan).toHaveBeenLastCalledWith(62);
		send("pointermove", touch(250));
		expect(time.pan).toHaveBeenLastCalledWith(59);
		send("pointerup", touch(250));
		send("pointermove", touch(300));
		expect(time.pan).toHaveBeenCalledTimes(2);
	});

	test("the click a pan may end with is stopped, so it does not seek; a tap's click goes through", () => {
		const { send } = zoomed();
		const click = () => ({ stopPropagation: vi.fn(), preventDefault: vi.fn() });
		send("pointerdown", touch(200));
		send("pointermove", touch(100));
		send("pointerup", touch(100));
		const after = click();
		send("click:capture", after);
		expect(after.stopPropagation).toHaveBeenCalled();
		// Only that one click: the next is its own.
		const next = click();
		send("click:capture", next);
		expect(next.stopPropagation).not.toHaveBeenCalled();
		send("pointerdown", touch(200));
		send("pointerup", touch(200));
		const tap = click();
		send("click:capture", tap);
		expect(tap.stopPropagation).not.toHaveBeenCalled();
	});

	test("nothing for a mouse, at fit, off the lanes, or for another finger", () => {
		const { time, send } = zoomed();
		send("pointerdown", { ...touch(200), pointerType: "mouse" });
		send("pointermove", { ...touch(100), pointerType: "mouse" });
		send("pointerdown", touch(200, 300, offLane));
		send("pointermove", touch(100, 300, offLane));
		send("pointerdown", touch(200));
		send("pointermove", { ...touch(100), pointerId: 8 });
		expect(time.pan).not.toHaveBeenCalled();

		const fit = { scale: 3, pan: vi.fn() };
		const dom = fakeElement();
		laneSwipe(() => null, fit)(dom.el);
		dom.send("pointerdown", touch(200));
		dom.send("pointermove", touch(100));
		expect(fit.pan).not.toHaveBeenCalled();
	});

	test("a drag the browser took for scrolling (cancelled) ends it, and detaching removes the listeners", () => {
		const { time, send, listeners, detach } = zoomed();
		send("pointerdown", touch(200));
		send("pointercancel", touch(200, 250));
		send("pointermove", touch(100));
		expect(time.pan).not.toHaveBeenCalled();
		(detach as () => void)();
		expect(listeners.size).toBe(0);
	});
});
