<script lang="ts">
	import type { Component } from "svelte";
	import LazyMount from "#lib/components/LazyMount.svelte";

	/** A page that mounts one component lazily, for LazyMount's own tests. */
	interface Props {
		load: () => Promise<{ default: Component<{ label: string }> }>;
		label: string;
	}
	let { load, label }: Props = $props();
</script>

<LazyMount {load} class="min-h-100px" name="thing">
	{#snippet children(Thing)}
		<Thing {label} />
	{/snippet}
</LazyMount>
