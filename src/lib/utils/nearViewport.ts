import type { Attachment } from "svelte/attachments";

/**
 * An attachment that tells, once, when an element comes near the screen:
 * within `margin` of the viewport's height below it or above it (a whole
 * screen by default), so what the element is to hold can be fetched before
 * it scrolls into view. The home page mounts its demos this way
 * (LazyMount.svelte). Where the browser has no IntersectionObserver it
 * tells at once.
 */
export function nearViewport(onnear: () => void, margin = "100%"): Attachment<HTMLElement> {
	return (element) => {
		if (typeof IntersectionObserver !== "function") {
			onnear();
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (!entries.some((entry) => entry.isIntersecting)) return;
				observer.disconnect();
				onnear();
			},
			{ rootMargin: `${margin} 0px ${margin} 0px` },
		);
		observer.observe(element);
		return () => observer.disconnect();
	};
}
