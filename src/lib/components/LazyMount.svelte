<script lang="ts" generics="C">
	import type { Snippet } from "svelte";
	import { nearViewport } from "#lib/utils/nearViewport.js";

	/**
	 * A place on a page for a component whose code is fetched only when the
	 * place nears the screen (utils/nearViewport), so a long page does not
	 * download, parse and hydrate everything on it before its top can be
	 * used. The home page mounts its demos below the first one this way. The
	 * server draws the box alone: give it the height the component will have
	 * (`class="min-h-…"`), so the page does not move when it arrives.
	 *
	 *   <LazyMount load={() => import("#lib/components/Piano.svelte")} class="min-h-400px" name="piano">
	 *     {#snippet children(Piano)}<Piano keyboard={…} />{/snippet}
	 *   </LazyMount>
	 *
	 * A fetch that fails is left to reject: the page's own notice for a failed
	 * import (a new version is out) hears it.
	 */
	interface Props {
		/** The component's module, fetched once. */
		load: () => Promise<{ default: C }>;
		/** Draws the component, with whatever props the page gives it. */
		children: Snippet<[C]>;
		/** The box's classes: the height held for the component. */
		class?: string;
		/** Names the box (`data-lazy`), for a test or a measure. */
		name?: string;
	}
	let { load, children, class: klass = "", name }: Props = $props();

	let component = $state.raw<C | null>(null);
	function fetch() {
		void load().then((module) => (component = module.default));
	}
</script>

<div
	class={klass}
	data-lazy={name}
	aria-busy={component === null ? "true" : undefined}
	{@attach nearViewport(fetch)}
>
	{#if component !== null}{@render children(component)}{/if}
</div>
