<script lang="ts">
	import ContextMenu from "#lib/components/ContextMenu.svelte";
	import SongChangeRows from "#lib/components/SongChangeRows.svelte";
	import { SONG_CHANGE_LABELS, type SongChangeKind } from "#lib/constants/songChanges.js";
	import type { SongChanges } from "#lib/state/songChanges.svelte.js";

	/**
	 * The player's overlay on the tempo, the key or the time signature
	 * (docs/stem-engine.md, "Tempo, key and time signature from the
	 * transport"; Kevin, 2026-11-30): the readout is the button, and it
	 * opens that kind's changes as the rows the settings' Tempo & key tab
	 * has, to edit, remove and add to without leaving the player. The rows
	 * are the page's one `SongChanges`, so Save writes the song's changes
	 * whole, the other kinds as they stand; opening starts from the song's
	 * own rows. Add puts a change at the playhead (the first of a kind
	 * starts the song).
	 */
	let {
		kind,
		label,
		changes,
		at,
	}: {
		kind: SongChangeKind;
		/** The readout: the value in force at the playhead ("120 bpm", "F#m", "4/4"), empty when the song has none. */
		label: string;
		changes: SongChanges;
		/** The playhead, in seconds. */
		at: () => number;
	} = $props();

	const title = $derived(SONG_CHANGE_LABELS[kind]);
	const name = $derived(title.toLowerCase());

	let open = $state<"open" | "closed">("closed");
	/** Opening starts from the song's own rows: what an earlier visit left unsaved is gone. */
	function setOpen(next: "open" | "closed") {
		if (next === "open" && open !== "open") changes.reset();
		open = next;
	}
	async function save() {
		if (await changes.save()) open = "closed";
	}
</script>

<ContextMenu
	ariaLabel="{title}: {label || 'not set'}. Edit the {name} changes"
	title="Edit the song's {name} changes"
	iconClass=""
	label={label || `Set ${name}`}
	labelClasses={label ? "" : "opacity-60"}
	clearButtonBaseClasses
	buttonClasses="cursor-pointer text-left leading-none hover-text-accent"
	position="bottom right"
	popoverClasses="w-22rem max-w-[calc(100vw-1rem)] !max-h-[min(70vh,32rem)] overflow-y-auto"
	bind:openState={() => open, setOpen}
	items={[{ kind: "snippet", snippet: editor }]}
/>

{#snippet editor()}
	<div class="grid gap-3 px-3 text-15px">
		<h3 class="text-15px font-700">{title}</h3>
		<SongChangeRows {changes} {kind} />
		{#if changes.error}<p class="text-sm text-red-300" role="alert">{changes.error}</p>{/if}
		<div class="flex flex-wrap items-center gap-2">
			<button
				class="button button-xs"
				type="button"
				aria-label="Add a {name} change at the playhead"
				title="A {name} change where the playhead is"
				onclick={() => changes.add(kind, at())}
			>
				<span class="i-ph-plus" aria-hidden="true"></span> Add
			</button>
			<button
				class="button button-xs"
				type="button"
				disabled={changes.saving}
				onclick={() => void save()}
			>
				{changes.saving ? "Saving…" : "Save"}
			</button>
			<button class="link text-sm" type="button" onclick={() => (open = "closed")}>Cancel</button>
		</div>
	</div>
{/snippet}
