// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { installFakeIntersectionObserver } from "../../../tests/helpers/fakeIntersectionObserver";
import { nearViewport } from "./nearViewport";

let fake: ReturnType<typeof installFakeIntersectionObserver>;
let element: HTMLDivElement;
beforeEach(() => {
	fake = installFakeIntersectionObserver();
	element = document.createElement("div");
});
afterEach(() => fake.restore());

describe("nearViewport", () => {
	test("watches the element with a margin of one screen below and above, and tells once when it comes within it", () => {
		const onnear = vi.fn();
		nearViewport(onnear)(element);
		expect(fake.observers).toHaveLength(1);
		expect(fake.observers[0].options.rootMargin).toBe("100% 0px 100% 0px");
		expect(onnear).not.toHaveBeenCalled();

		fake.show(element, false);
		expect(onnear).not.toHaveBeenCalled();
		fake.show(element);
		expect(onnear).toHaveBeenCalledOnce();
		// Told once: the watching is over.
		expect(fake.observers[0].disconnected).toBe(true);
	});

	test("takes another margin", () => {
		nearViewport(() => {}, "50%")(element);
		expect(fake.observers[0].options.rootMargin).toBe("50% 0px 50% 0px");
	});

	test("detached before it came near, it stops watching and never tells", () => {
		const onnear = vi.fn();
		const detach = nearViewport(onnear)(element);
		if (typeof detach === "function") detach();
		expect(fake.observers[0].disconnected).toBe(true);
		expect(onnear).not.toHaveBeenCalled();
	});

	test("in a browser with no IntersectionObserver, it tells at once", () => {
		fake.restore();
		vi.stubGlobal("IntersectionObserver", undefined);
		const onnear = vi.fn();
		nearViewport(onnear)(element);
		expect(onnear).toHaveBeenCalledOnce();
	});
});
