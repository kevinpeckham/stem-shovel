import { vi } from "vite-plus/test";

/**
 * A stand-in for IntersectionObserver (jsdom has none): records what is
 * observed and with which options, and lets a test say an element came
 * into view or left it.
 */
export function installFakeIntersectionObserver() {
	const observers: FakeObserver[] = [];
	class FakeObserver {
		elements = new Set<Element>();
		disconnected = false;
		constructor(
			readonly callback: IntersectionObserverCallback,
			readonly options: IntersectionObserverInit = {},
		) {
			observers.push(this);
		}
		observe(element: Element) {
			this.elements.add(element);
		}
		unobserve(element: Element) {
			this.elements.delete(element);
		}
		disconnect() {
			this.disconnected = true;
			this.elements.clear();
		}
		takeRecords() {
			return [];
		}
	}
	vi.stubGlobal("IntersectionObserver", FakeObserver);
	/** Tells every observer watching `element` that it is (or is no longer) intersecting. */
	const show = (element: Element, isIntersecting = true) => {
		for (const observer of observers.filter((o) => o.elements.has(element)))
			observer.callback(
				[{ target: element, isIntersecting } as IntersectionObserverEntry],
				observer as unknown as IntersectionObserver,
			);
	};
	return { observers, show, restore: () => vi.unstubAllGlobals() };
}
