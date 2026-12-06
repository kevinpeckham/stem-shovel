import { installFakePopover } from "../../../tests/helpers/fakePopover";
import { fireEvent, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet, tick, type ComponentProps } from "svelte";
import { beforeAll, describe, expect, test, vi } from "vite-plus/test";
import ContextMenu from "./ContextMenu.svelte";

beforeAll(installFakePopover);

const custom = createRawSnippet(() => ({ render: () => `<p data-testid="custom">Custom</p>` }));

/**
 * Props with an accessor for `openState`, so the component's `bind:openState`
 * writes reach the test (Svelte binds through the props object's setter when
 * a component is mounted directly, as Testing Library does).
 */
function boundProps(items: ContextMenuItems) {
	let openState: "open" | "closed" = "closed";
	return {
		items,
		get openState() {
			return openState;
		},
		set openState(v: "open" | "closed") {
			openState = v;
		},
		read: () => openState,
	};
}
type ContextMenuItems = NonNullable<ComponentProps<typeof ContextMenu>["items"]>;

describe("ContextMenu", () => {
	test("the trigger carries the aria-label and invokes a closed popover", async () => {
		render(ContextMenu, { props: { ariaLabel: "Song actions", items: [{ label: "Rename" }] } });
		const trigger = screen.getByRole("button", { name: "Song actions" });
		const popover = document.querySelector("[popover]") as HTMLElement;
		expect(trigger).toHaveAttribute("popovertarget", popover.id);
		await tick();
		expect(popover.style.display).toBe("none");
		expect(screen.queryByText("Rename")).toBeNull();
	});

	test("clicking the trigger opens the menu; a button item runs its action and closes it", async () => {
		const user = userEvent.setup();
		const action = vi.fn();
		const props = boundProps([{ label: "Delete", action }]);
		render(ContextMenu, { props });
		await user.click(screen.getByRole("button", { name: "More actions" }));
		expect(props.read()).toBe("open");
		const item = screen.getByRole("button", { name: "Delete" });
		expect(item).toBeVisible();
		await user.click(item);
		expect(action).toHaveBeenCalledTimes(1);
		expect(props.read()).toBe("closed");
		expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
	});

	test("items: links carry href, title and target; disabled buttons do not fire; condition hides", async () => {
		const user = userEvent.setup();
		const action = vi.fn();
		const hidden = vi.fn();
		render(ContextMenu, {
			props: {
				items: [
					{ label: "Open song", href: "/band/songs/s1", title: "Go", target: "_blank" },
					{ label: "Download", action, disabled: true },
					{ label: "Never", action: hidden, condition: false },
					{ label: "Neither", action: hidden, condition: () => false },
					{ label: "Shown", action, condition: () => true },
				],
			},
		});
		await user.click(screen.getByRole("button", { name: "More actions" }));
		const link = screen.getByRole("link", { name: "Open song" });
		expect(link).toHaveAttribute("href", "/band/songs/s1");
		expect(link).toHaveAttribute("title", "Go");
		expect(link).toHaveAttribute("target", "_blank");
		const download = screen.getByRole("button", { name: "Download" });
		expect(download).toBeDisabled();
		await user.click(download);
		expect(action).not.toHaveBeenCalled();
		expect(screen.queryByText("Never")).toBeNull();
		expect(screen.queryByText("Neither")).toBeNull();
		expect(screen.getByRole("button", { name: "Shown" })).toBeInTheDocument();
		expect(hidden).not.toHaveBeenCalled();
	});

	test("divider, heading, notice and snippet kinds render", async () => {
		const user = userEvent.setup();
		render(ContextMenu, {
			props: {
				items: [
					{ kind: "heading", label: "Stems" },
					{ kind: "notice", notice: "Decoding…" },
					{ kind: "divider", id: "d" },
					{ kind: "snippet", snippet: custom },
					{ label: () => "Dynamic", action: () => {} },
				],
			},
		});
		await user.click(screen.getByRole("button", { name: "More actions" }));
		expect(screen.getByText("Stems")).toHaveClass("uppercase");
		expect(screen.getByText("Decoding…")).toBeInTheDocument();
		expect(screen.getByTestId("custom")).toHaveTextContent("Custom");
		expect(screen.getByRole("button", { name: "Dynamic" })).toBeInTheDocument();
		// One list item per rendered item; the divider is an empty one.
		const items = screen.getAllByRole("listitem");
		expect(items).toHaveLength(5);
		expect(items[2]).toHaveTextContent("");
		expect(items[2].querySelector("div")).toHaveClass("border-b");
	});

	test("Escape closes the menu and the binding follows", async () => {
		const user = userEvent.setup();
		const props = boundProps([{ label: "Rename", action: () => {} }]);
		render(ContextMenu, { props });
		await user.click(screen.getByRole("button", { name: "More actions" }));
		expect(props.read()).toBe("open");
		await user.keyboard("{Escape}");
		expect(props.read()).toBe("closed");
		expect(screen.queryByRole("button", { name: "Rename" })).toBeNull();
	});

	test("focus leaving the menu closes it", async () => {
		const user = userEvent.setup();
		const props = boundProps([{ label: "Rename", action: () => {} }]);
		render(ContextMenu, { props });
		const outside = document.createElement("button");
		document.body.append(outside);
		await user.click(screen.getByRole("button", { name: "More actions" }));
		const item = screen.getByRole("button", { name: "Rename" });
		// Focus moving within the menu keeps it open; moving out closes it.
		await fireEvent.focusOut(item, { relatedTarget: item });
		expect(props.read()).toBe("open");
		await fireEvent.focusOut(item, { relatedTarget: outside });
		expect(props.read()).toBe("closed");
		outside.remove();
	});

	test("openState opens the menu from the parent, and rerendering it closed closes it", async () => {
		const { rerender } = render(ContextMenu, {
			props: { openState: "open", items: [{ label: "Rename", action: () => {} }] },
		});
		await tick();
		expect(screen.getByRole("button", { name: "Rename" })).toBeVisible();
		await rerender({ openState: "closed" });
		expect(screen.queryByRole("button", { name: "Rename" })).toBeNull();
	});

	test("at: the trigger is a hidden anchor at the pointer, and openState opens the menu there", async () => {
		render(ContextMenu, {
			props: {
				at: { x: 120, y: 40 },
				openState: "open",
				items: [{ label: "Seek here", action: () => {} }],
			},
		});
		await tick();
		// aria-hidden, so not by role: the anchor is decoration, the menu is what is read.
		const trigger = document.querySelector<HTMLElement>("button[popovertarget]")!;
		expect(trigger).toHaveAttribute("aria-label", "More actions");
		expect(trigger).toHaveClass("fixed");
		expect(trigger).toHaveAttribute("aria-hidden", "true");
		expect(trigger).toHaveAttribute("tabindex", "-1");
		expect(trigger.style.left).toBe("120px");
		expect(trigger.style.top).toBe("40px");
		expect(screen.getByRole("button", { name: "Seek here" })).toBeVisible();
		// Below and to the right of the pointer, flipping where it would leave the viewport.
		expect(screen.getByRole("button", { name: "Seek here" }).closest("[popover]")).toHaveClass(
			"[position-area:bottom_span-right]",
		);
	});

	test("opens above a trigger with no room below, on the side asked for with room, and never by the browser's flip", async () => {
		const user = userEvent.setup();
		const box = (top: number, height: number, left = 100, width = 20) =>
			({ top, left, width, height, bottom: top + height, right: left + width }) as DOMRect;
		render(ContextMenu, {
			props: { items: [{ label: "Rename", action: () => {} }], position: "bottom right" },
		});
		const trigger = screen.getByRole("button", { name: "More actions" });
		const popover = document.querySelector("[popover]") as HTMLElement;
		popover.getBoundingClientRect = () => box(0, 300, 0, 200);

		// jsdom's window is 768 px tall: 20 px under the trigger, 728 above it.
		trigger.getBoundingClientRect = () => box(728, 20);
		await user.click(trigger);
		expect(popover).toHaveClass("[position-area:top_span-right]");
		expect(popover).not.toHaveClass("invisible");
		expect(popover.className).not.toContain("position-try-fallbacks");

		// Scrolled up while open, it has room below again and returns there.
		trigger.getBoundingClientRect = () => box(100, 20);
		window.dispatchEvent(new Event("scroll"));
		await tick();
		expect(popover).toHaveClass("[position-area:bottom_span-right]");

		// Closed and reopened low in the window, it starts over from the measurement.
		await user.click(trigger);
		trigger.getBoundingClientRect = () => box(728, 20);
		await user.click(trigger);
		expect(popover).toHaveClass("[position-area:top_span-right]");
	});

	test("at the pointer the menu turns left where it would leave the viewport's right edge", async () => {
		const box = (top: number, left: number, width: number, height: number) =>
			({ top, left, width, height, bottom: top + height, right: left + width }) as DOMRect;
		render(ContextMenu, {
			props: {
				items: [{ label: "Seek here", action: () => {} }],
				at: { x: 1000, y: 40 },
				openState: "closed",
			},
		});
		const trigger = document.querySelector<HTMLElement>("button[popovertarget]")!;
		const popover = document.querySelector("[popover]") as HTMLElement;
		// jsdom's window is 1024 px wide.
		trigger.getBoundingClientRect = () => box(40, 1000, 1, 1);
		popover.getBoundingClientRect = () => box(0, 0, 224, 120);
		popover.showPopover();
		await tick();
		expect(popover).toHaveClass("[position-area:bottom_span-left]");
	});

	test("a disabled trigger renders disabled, with a label after the icon", () => {
		render(ContextMenu, { props: { disabled: true, label: "Options", ariaLabel: "Options" } });
		const trigger = screen.getByRole("button", { name: "Options" });
		expect(trigger).toBeDisabled();
		expect(trigger).toHaveTextContent("Options");
	});
});
