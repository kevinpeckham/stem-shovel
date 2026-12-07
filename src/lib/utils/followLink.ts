/**
 * Goes where a stored link points (a notification's): within the app when
 * the address is one of its pages, else by loading the address as a plain
 * link would. SvelteKit's `goto` rejects an address it has no page for
 * (`navigation_route_missing`): a file's permanent link (`/f/<code>`, a
 * finished DAWproject's notification) and an address only a redirect
 * serves (one from before a rename) are answered by the server alone, so
 * the row in the inbox did nothing when pressed (STEM-SHOVEL-89). `go` is
 * the page's `goto` with its options; `leave` is the browser's own load.
 */
export async function followLink(
	href: string,
	go: (href: string) => Promise<unknown>,
	leave: (href: string) => void = (to) => location.assign(to),
): Promise<void> {
	try {
		await go(href);
	} catch {
		leave(href);
	}
}
