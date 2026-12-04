import { render, screen, waitFor } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { installFakeIntersectionObserver } from "../../../tests/helpers/fakeIntersectionObserver";
import Labelled from "../../../tests/helpers/Labelled.svelte";
import LazyMountHost from "../../../tests/helpers/LazyMountHost.svelte";

let fake: ReturnType<typeof installFakeIntersectionObserver>;
beforeEach(() => {
	fake = installFakeIntersectionObserver();
});
afterEach(() => fake.restore());

const box = () => document.querySelector<HTMLElement>('[data-lazy="thing"]');

describe("LazyMount", () => {
	test("draws only its box, with the classes that hold its place, and fetches nothing until the box nears the screen", async () => {
		const load = vi.fn(async () => ({ default: Labelled }));
		render(LazyMountHost, { props: { load, label: "one" } });
		await tick();
		expect(box()).toHaveClass("min-h-100px");
		expect(box()).toHaveAttribute("aria-busy", "true");
		expect(load).not.toHaveBeenCalled();
		expect(screen.queryByTestId("labelled")).toBeNull();
	});

	test("near the screen, it fetches the component once and draws it with the page's props, which stay live", async () => {
		const load = vi.fn(async () => ({ default: Labelled }));
		const { rerender } = render(LazyMountHost, { props: { load, label: "one" } });
		fake.show(box()!);
		await waitFor(() => expect(screen.getByTestId("labelled")).toHaveTextContent("one"));
		expect(load).toHaveBeenCalledOnce();
		expect(box()).not.toHaveAttribute("aria-busy");
		await rerender({ load, label: "two" });
		expect(screen.getByTestId("labelled")).toHaveTextContent("two");
		expect(load).toHaveBeenCalledOnce();
	});
});
