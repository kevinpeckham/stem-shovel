/**
 * For an instrument living in a host's audio context (Dawn's, the looper's,
 * the Practice Amp's): `letGo` runs once when that context closes, however
 * it came to (the page left, a start that failed partway), so the
 * instrument's next sound makes a context of its own instead of playing
 * into a dead one. The instrument checks that the context is still the one
 * it holds: another host may have taken over since.
 */
export function whenContextCloses(ctx: AudioContext, letGo: () => void): void {
	const onchange = () => {
		if (ctx.state !== "closed") return;
		ctx.removeEventListener("statechange", onchange);
		letGo();
	};
	ctx.addEventListener("statechange", onchange);
}
