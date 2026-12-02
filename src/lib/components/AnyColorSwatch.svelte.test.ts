import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, test, vi } from "vite-plus/test";
import AnyColorSwatch from "./AnyColorSwatch.svelte";

const swatchOf = (input: HTMLElement) => input.closest("label") as HTMLElement;

describe("AnyColorSwatch", () => {
	test("with no color chosen it is a color wheel with a plus on it, so it reads as a picker and not as one more tint", () => {
		render(AnyColorSwatch, { props: { color: null } });
		const input = screen.getByLabelText("Any color") as HTMLInputElement;
		const swatch = swatchOf(input);
		expect(swatch.dataset.chosen).toBe("false");
		expect(swatch.style.background).toMatch(/conic-gradient/);
		expect(swatch.querySelector("[data-plus]")).not.toBeNull();
		expect(swatch.title).toBe("Any color");
		// The picker opens on a color of the palette, not on black.
		expect(input.value).toBe("#7fb2c2");
	});

	test("a chosen color: the swatch wears it, ringed, with no plus, and says which", () => {
		render(AnyColorSwatch, { props: { color: "#c0ffee" } });
		const input = screen.getByLabelText("Any color") as HTMLInputElement;
		const swatch = swatchOf(input);
		expect(swatch.dataset.chosen).toBe("true");
		expect(swatch.style.background).toMatch(/#c0ffee|rgb\(192, 255, 238\)/);
		expect(swatch.querySelector("[data-plus]")).toBeNull();
		expect(swatch.title).toBe("Any color (#c0ffee)");
		expect(input.value).toBe("#c0ffee");
	});

	test("a drag reports each color as it goes and the committed one once, in lower case", async () => {
		const oninput = vi.fn();
		const onchange = vi.fn();
		render(AnyColorSwatch, { props: { color: null, oninput, onchange } });
		const input = screen.getByLabelText("Any color");
		await fireEvent.input(input, { target: { value: "#FF5706" } });
		expect(oninput).toHaveBeenLastCalledWith("#ff5706");
		expect(onchange).not.toHaveBeenCalled();
		await fireEvent.change(input, { target: { value: "#FF5706" } });
		expect(onchange).toHaveBeenCalledExactlyOnceWith("#ff5706");
	});

	test("takes the caller's size, and works with only one of the two handlers", async () => {
		const oninput = vi.fn();
		render(AnyColorSwatch, { props: { color: null, oninput, class: "h-6 w-6" } });
		const input = screen.getByLabelText("Any color");
		expect(swatchOf(input)).toHaveClass("h-6", "w-6");
		await fireEvent.change(input, { target: { value: "#112233" } });
		expect(oninput).not.toHaveBeenCalled();
	});
});
