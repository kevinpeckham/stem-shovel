// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { REACH_DWELL_MS } from "#lib/constants/reach.js";
import { reachedFor } from "./reachedFor";

let element: HTMLDivElement;
let button: HTMLButtonElement;
let onreach: ReturnType<typeof vi.fn<(gesture: boolean) => void>>;
let detach: (() => void) | void;

const pointer = (type: string, pointerType: string) => {
	const event = new Event(type, { bubbles: false });
	Object.defineProperty(event, "pointerType", { value: pointerType });
	element.dispatchEvent(event);
};

beforeEach(() => {
	vi.useFakeTimers();
	element = document.createElement("div");
	button = document.createElement("button");
	element.append(button);
	document.body.append(element);
	onreach = vi.fn<(gesture: boolean) => void>();
	detach = reachedFor(onreach)(element);
});
afterEach(() => {
	if (typeof detach === "function") detach();
	element.remove();
	vi.useRealTimers();
});

describe("reachedFor", () => {
	test("a click inside is a reach made with a gesture, heard before the control's own handler", () => {
		const order: string[] = [];
		onreach.mockImplementation(() => void order.push("reach"));
		button.addEventListener("click", () => order.push("button"));
		button.click();
		expect(onreach).toHaveBeenCalledExactlyOnceWith(true);
		expect(order).toEqual(["reach", "button"]);
	});

	test("keyboard focus arriving inside is a reach without a gesture", () => {
		button.focus();
		expect(onreach).toHaveBeenCalledExactlyOnceWith(false);
	});

	test("a mouse that stays over it is a reach; one that only passes across is not", () => {
		pointer("pointerenter", "mouse");
		vi.advanceTimersByTime(REACH_DWELL_MS - 1);
		pointer("pointerleave", "mouse");
		vi.advanceTimersByTime(1000);
		expect(onreach).not.toHaveBeenCalled();

		pointer("pointerenter", "mouse");
		vi.advanceTimersByTime(REACH_DWELL_MS);
		expect(onreach).toHaveBeenCalledExactlyOnceWith(false);
	});

	test("a finger that lands on it and scrolls away is not a reach: touch reaches by tapping", () => {
		pointer("pointerenter", "touch");
		vi.advanceTimersByTime(5000);
		expect(onreach).not.toHaveBeenCalled();
	});

	test("detached, it hears nothing and a pending dwell is dropped", () => {
		pointer("pointerenter", "mouse");
		if (typeof detach === "function") detach();
		detach = undefined;
		vi.advanceTimersByTime(5000);
		button.click();
		expect(onreach).not.toHaveBeenCalled();
	});
});
