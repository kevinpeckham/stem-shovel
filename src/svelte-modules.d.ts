/**
 * What a `.svelte` import is to the linter (`vp check`), which cannot run
 * Svelte's content mapper (oxc-project/oxc#30721). svelte-check reads the
 * components themselves and never this file (tsconfig.svelte.json), so a
 * wrong prop or a missing component still fails `bun run check`. Goes when
 * Oxlint runs content mappers.
 */
declare module "*.svelte" {
	import type { Component } from "svelte";
	/* oxlint-disable typescript/no-explicit-any -- any component at all */
	const component: Component<any, any, any>;
	/** `StemUploader` as a type is a mounted one: what `bind:this` holds. */
	type component = Record<string, any>;
	export default component;
}
