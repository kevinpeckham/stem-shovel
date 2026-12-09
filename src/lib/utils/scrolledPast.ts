import type { Attachment } from "svelte/attachments";

/**
 * An attachment that tells whether an element has left by the top of the
 * window: true once it is out of view above, false while any of it shows
 * or it is still below. The stem player uses it to bring up a phone's
 * compact transport when the full one has scrolled away
 * (MiniTransport.svelte). An IntersectionObserver, so no scroll listener;
 * where the browser has none it tells nothing. Tells false when the
 * element goes.
 */
export function scrolledPast(onchange: (past: boolean) => void): Attachment<HTMLElement> {
	return (element) => {
		if (typeof IntersectionObserver !== "function") return;
		const observer = new IntersectionObserver(([entry]) => {
			if (entry) onchange(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0);
		});
		observer.observe(element);
		return () => {
			observer.disconnect();
			onchange(false);
		};
	};
}
