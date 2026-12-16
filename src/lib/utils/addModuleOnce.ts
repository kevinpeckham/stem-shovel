/**
 * A worklet's module added to a context once: `memo` (the caller's, one
 * per module) holds the load for each context, so a second call waits on
 * the first and a context that has the module is not asked again. A load
 * that fails is forgotten: a file refused once (the firewall's 429, a
 * dropped connection) must not stay refused for the context's life.
 */
export function addModuleOnce<C extends BaseAudioContext>(
	memo: WeakMap<C, Promise<void>>,
	ctx: C,
	url: string,
): Promise<void> {
	let loading = memo.get(ctx);
	if (!loading) {
		loading = ctx.audioWorklet.addModule(url).catch((e: unknown) => {
			memo.delete(ctx);
			throw e;
		});
		memo.set(ctx, loading);
	}
	return loading;
}
