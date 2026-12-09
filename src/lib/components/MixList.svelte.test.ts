import { render, screen } from "@testing-library/svelte";
import { describe, expect, test } from "vite-plus/test";
import { formatDate } from "#lib/utils/formatDate.js";
import MixList from "./MixList.svelte";

const at = new Date("2026-10-09T12:00:00Z");
const mixes = [
	{ id: "a", version: 3, label: "first-bounce", createdAt: at, uploader: { name: "Ada" } },
	{ id: "b", version: 4, label: "Test Mix", createdAt: at, uploader: null },
];
const props = (counts: [string, number][] = []) => ({
	mixes,
	commentCounts: new Map(counts),
	hrefOf: (id: string) => `/mixes/${id}`,
});

describe("MixList", () => {
	test("lists the mixes newest first, each a link to its own page", () => {
		render(MixList, { props: props() });
		const links = screen.getAllByRole("link");
		expect(links.map((a) => a.getAttribute("href"))).toEqual(["/mixes/b", "/mixes/a"]);
		expect(links[0]).toHaveTextContent("v4");
		expect(links[0]).toHaveTextContent("Test Mix");
	});
	test("a mix's line says how many comments, who and when, each part only when there is one", () => {
		render(MixList, { props: props([["a", 2]]) });
		const [newest, older] = screen.getAllByRole("link");
		expect(older).toHaveTextContent(`2 comments · Ada · ${formatDate(at)}`);
		expect(newest).toHaveTextContent(formatDate(at));
		expect(newest).not.toHaveTextContent("·");
	});
	test("one comment is singular", () => {
		render(MixList, { props: props([["a", 1]]) });
		expect(screen.getAllByRole("link")[1]).toHaveTextContent("1 comment · Ada");
	});
	test("the rows may shrink: the list and its box are one-column grids, and a row's name wraps under it", () => {
		// A plain grid's column is as wide as its widest row will not shrink below: the rows ran past a phone's screen.
		render(MixList, { props: props() });
		expect(screen.getByRole("region", { name: "Mixes" })).toHaveClass("grid-cols-1");
		expect(screen.getByRole("list", { name: "All mixes" })).toHaveClass("grid-cols-1");
		expect(screen.getByText("Test Mix")).not.toHaveClass("truncate");
	});
	test("says so when there are none, and offers the upload to who may edit", () => {
		render(MixList, { props: { ...props(), mixes: [], canEdit: true } });
		expect(screen.getByText(/No mixes yet\. Upload the first bounce/)).toBeInTheDocument();
		expect(screen.getByRole("button", { name: /Upload Mix/ })).toBeInTheDocument();
	});
});
