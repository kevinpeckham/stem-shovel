/**
 * An attachment for what a FloatingPanel holds. Below lg the panel is docked
 * in the page's flow, and one opened from a button elsewhere on the page may
 * appear off screen (the tuner, opened from the amp's toolbar): the node is
 * brought into view as it mounts. A floating panel is on screen wherever
 * the page is scrolled, so nothing moves.
 */
export function revealDocked(node: HTMLElement): void {
	const panel = node.closest('[role="dialog"]');
	if (!panel || getComputedStyle(panel).position === "fixed") return;
	node.scrollIntoView({ block: "center" });
}
