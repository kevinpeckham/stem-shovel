import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { scrolledPast } from "./scrolledPast";

/** A stand-in IntersectionObserver: the test plays the browser's part through `tell`. */
function fakeObserver() {
	const made: { tell: (entry: object) => void; disconnected: boolean }[] = [];
	class Fake {
		disconnected = false;
		constructor(private callback: (entries: object[]) => void) {
			made.push(this as never);
		}
		observe() {}
		disconnect() {
			this.disconnected = true;
		}
		tell(entry: object) {
			this.callback([entry]);
		}
	}
	vi.stubGlobal("IntersectionObserver", Fake);
	return made;
}
const entry = (isIntersecting: boolean, top: number, height = 100) => ({
	isIntersecting,
	boundingClientRect: { top, bottom: top + height },
});

describe("scrolledPast", () => {
	afterEach(() => vi.unstubAllGlobals());
	const element = {} as HTMLElement;

	it("tells true once the element has left by the top of the window, false while it is in view or still below", () => {
		const made = fakeObserver();
		const told: boolean[] = [];
		scrolledPast((past) => told.push(past))(element);
		made[0]!.tell(entry(true, 300));
		made[0]!.tell(entry(false, -180));
		made[0]!.tell(entry(true, -40));
		made[0]!.tell(entry(false, 900));
		expect(told).toEqual([false, true, false, false]);
	});

	it("stops watching, and tells false, when the element goes", () => {
		const made = fakeObserver();
		const told: boolean[] = [];
		const stop = scrolledPast((past) => told.push(past))(element) as () => void;
		made[0]!.tell(entry(false, -180));
		stop();
		expect(made[0]!.disconnected).toBe(true);
		expect(told).toEqual([true, false]);
	});

	it("tells nothing in a browser without IntersectionObserver", () => {
		vi.stubGlobal("IntersectionObserver", undefined);
		const told: boolean[] = [];
		expect(scrolledPast((past) => told.push(past))(element)).toBeUndefined();
		expect(told).toEqual([]);
	});
});
