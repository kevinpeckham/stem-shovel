import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { describe, expect, test, vi } from "vite-plus/test";
import { createListView } from "#lib/state/listView.svelte.js";
import type { ListViewConfig } from "#lib/utils/applyListView.js";
import ListControls from "./ListControls.svelte";

interface Row {
	name: string;
	status: "open" | "closed";
}
const rows: Row[] = [
	{ name: "Chart export", status: "closed" },
	{ name: "Bass buzz", status: "open" },
	{ name: "Amp presets", status: "open" },
];
const config: ListViewConfig<Row> = {
	text: (r) => [r.name],
	sorts: [
		{ id: "default", label: "As filed" },
		{ id: "name", label: "Name", value: (r) => r.name },
	],
	filters: [
		{
			id: "status",
			label: "Status",
			options: [
				{ value: "open", label: "Open" },
				{ value: "closed", label: "Closed" },
			],
			test: (r, v) => r.status === v,
		},
	],
};
const setup = (query = "", over: Partial<ListViewConfig<Row>> = {}) => {
	const view = createListView(
		() => ({ ...config, ...over }),
		() => rows,
		{ params: new URLSearchParams(query), write: vi.fn() },
	);
	// `as never`: the linter's TypeScript does not read a .svelte file's generics (svelte-check does).
	render(ListControls, {
		props: { view: view as never, label: "Search reports", noun: ["report", "reports"] },
	});
	return view;
};
const names = (view: { rows: readonly Row[] }) => view.rows.map((r) => r.name);

describe("ListControls", () => {
	test("a search box, the sorts in a menu and each filter as a row of buttons with All first", () => {
		setup();
		expect(screen.getByRole("searchbox", { name: "Search reports" })).toHaveValue("");
		const sort = screen.getByRole("combobox", { name: "Sort" }) as HTMLSelectElement;
		expect([...sort.options].map((o) => o.textContent)).toEqual(["As filed", "Name"]);
		expect(sort.value).toBe("default");
		const status = screen.getByRole("group", { name: "Status" });
		const buttons = within(status).getAllByRole("button");
		expect(buttons.map((b) => b.textContent?.trim())).toEqual(["All", "Open", "Closed"]);
		expect(buttons.map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);
		// Nothing asked: no count, nothing to clear.
		expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
	});

	test("typing searches, and the count says how many of the list are left", async () => {
		const view = setup();
		await fireEvent.input(screen.getByRole("searchbox"), { target: { value: "bass" } });
		expect(names(view)).toEqual(["Bass buzz"]);
		expect(screen.getByRole("status")).toHaveTextContent("1 of 3 reports");
	});

	test("a filter's button chooses it, All lets go of it", async () => {
		const view = setup();
		const status = screen.getByRole("group", { name: "Status" });
		await fireEvent.click(within(status).getByRole("button", { name: "Open" }));
		expect(names(view)).toEqual(["Bass buzz", "Amp presets"]);
		expect(within(status).getByRole("button", { name: "Open" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		expect(screen.getByRole("status")).toHaveTextContent("2 of 3 reports");
		await fireEvent.click(within(status).getByRole("button", { name: "All" }));
		expect(view.rows).toHaveLength(3);
	});

	test("the menu sorts", async () => {
		const view = setup();
		await fireEvent.change(screen.getByRole("combobox", { name: "Sort" }), {
			target: { value: "name" },
		});
		expect(names(view)).toEqual(["Amp presets", "Bass buzz", "Chart export"]);
	});

	test("it opens showing the view it was given, and Clear goes back", async () => {
		const view = setup("q=amp&sort=name&status=open");
		expect(screen.getByRole("searchbox")).toHaveValue("amp");
		expect((screen.getByRole("combobox", { name: "Sort" }) as HTMLSelectElement).value).toBe(
			"name",
		);
		expect(screen.getByRole("status")).toHaveTextContent("1 of 3 reports");
		await fireEvent.click(screen.getByRole("button", { name: "Clear" }));
		flushSync();
		expect(view.rows).toHaveLength(3);
		expect(screen.getByRole("searchbox")).toHaveValue("");
		expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
	});

	test("says so when nothing matches, and not for a list that is empty to begin with", async () => {
		setup();
		expect(screen.queryByText("Nothing matches.")).toBeNull();
		await fireEvent.input(screen.getByRole("searchbox"), { target: { value: "zebra" } });
		expect(screen.getByRole("status")).toHaveTextContent("0 of 3 reports");
		expect(screen.getByText("Nothing matches.")).toBeInTheDocument();
	});

	test("a list with one sort has no sort menu, and one with no filters has no groups", () => {
		setup("", { sorts: [config.sorts[0]!], filters: [] });
		expect(screen.queryByRole("combobox")).toBeNull();
		expect(screen.queryByRole("group")).toBeNull();
		expect(screen.getByRole("searchbox")).toBeInTheDocument();
	});
});
