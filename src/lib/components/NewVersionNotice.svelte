<script lang="ts">
	import { updated } from "$app/state";

	/**
	 * Tells a tab that a newer release is out (docs/environment.md, "A new
	 * release reaches every tab"). The version poll and the root layout get a
	 * tab onto new code at its next navigation; this is for the tab that does
	 * not navigate: a song left open and worked in, where picking an
	 * arrangement or a panel only rewrites the URL. Reload is the member's
	 * click, so nothing playing, recording or unsaved is lost under them.
	 * Dismissed, it stays away while the tab is in use and returns when the tab
	 * is come back to. SvelteKit itself asks whether a release is out when a
	 * tab is come back to and on every data or remote response, beside the
	 * poll, so `updated.current` is not long behind. `dismissed` is bindable
	 * so the stack that holds the notice knows whether it shows.
	 */
	let { dismissed = $bindable(false) }: { dismissed?: boolean } = $props();

	function tabChanged() {
		if (document.visibilityState === "visible") dismissed = false;
	}
</script>

<svelte:document onvisibilitychange={tabChanged} />

{#if updated.current && !dismissed}
	<div
		class="pointer-events-auto flex max-w-sm items-start gap-3 rounded-md border-l-4 border-blue-300/60 bg-oxford-800 px-4 py-3 text-15px text-neutral-100 shadow-lg shadow-black/50"
		role="status"
		data-notification="info"
	>
		<p class="min-w-0 grow">
			A new version of Stem Shovel is ready.
			<button type="button" class="ml-1 link" onclick={() => location.reload()}>Reload</button>
		</p>
		<button
			type="button"
			class="shrink-0 opacity-60 hover-opacity-100"
			aria-label="Dismiss"
			onclick={() => (dismissed = true)}
		>
			<span class="block i-ph-x"></span>
		</button>
	</div>
{/if}
