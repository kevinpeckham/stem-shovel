<script lang="ts">
	import {
		SONG_CHANGE_KINDS,
		SONG_CHANGE_LABELS,
		type SongChangeKind,
	} from "#lib/constants/songChanges.js";
	import type { SongChanges } from "#lib/state/songChanges.svelte.js";

	/**
	 * The rows a song's tempo, key and time signature changes are edited in:
	 * when each starts, what changes, its value, and Remove. The settings'
	 * Tempo & key tab shows every row; the player's overlays (the tempo, the
	 * key and the time signature on the transport) show one `kind`, with no
	 * choice of kind. Either way the rows are the one `SongChanges` list, so
	 * a save from anywhere writes the song's changes whole.
	 */
	let { changes, kind = null }: { changes: SongChanges; kind?: SongChangeKind | null } = $props();

	const uid = $props.id();
	const VALUE_PLACEHOLDER: Record<SongChangeKind, string> = {
		tempo: "120",
		key: "F#m",
		meter: "4/4",
	};
	/** Each row with its place in the whole list, which Remove and the bindings go by. */
	const shown = $derived(
		changes.rows
			.map((row, index) => ({ row, index }))
			.filter(({ row }) => kind === null || row.kind === kind),
	);
	/**
	 * One line always for a single kind; with the kind's own column, two lines on a phone and one from sm up.
	 * The position is wide enough to show a bar, beat and fraction whole ("108 | 3 | 0.851": a fraction out
	 * of view is a row off its bar line that nobody sees), and gives way where the value needs the room
	 * (a narrow overlay, a tempo row with its unit).
	 */
	const layout = $derived(
		kind
			? { row: "grid-cols-[minmax(6rem,9.5rem)_1fr_auto]", value: "" }
			: {
					row: "mb-2 grid-cols-[minmax(6rem,10rem)_1fr_auto] sm:mb-0 sm:grid-cols-[10rem_9rem_1fr_auto]",
					value: "col-span-2 sm:col-span-1",
				},
	);
	/** What a one-kind list says when the song has none of it. */
	const none = $derived(kind ? `No ${SONG_CHANGE_LABELS[kind].toLowerCase()} yet.` : "");
</script>

<div class="grid gap-2">
	{#each shown as { row, index } (index)}
		{@const units = changes.unitLabels(row)}
		<div class="grid items-center gap-2 {layout.row}">
			<input
				class="field font-mono text-sm"
				placeholder={changes.positionPlaceholder}
				bind:value={changes.rows[index]!.time}
				aria-label="Change time"
			/>
			{#if !kind}
				<select
					class="field col-span-2 text-sm sm:col-span-1"
					bind:value={changes.rows[index]!.kind}
					aria-label="What changes"
				>
					{#each SONG_CHANGE_KINDS as k (k)}
						<option value={k}>{SONG_CHANGE_LABELS[k]}</option>
					{/each}
				</select>
			{/if}
			<div class="flex gap-2 {layout.value}">
				<input
					class="field min-w-0 flex-1 font-mono text-sm"
					placeholder={VALUE_PLACEHOLDER[row.kind]}
					list={row.kind === "meter" ? `${uid}-time-signatures` : undefined}
					autocomplete="off"
					bind:value={changes.rows[index]!.value}
					aria-label="Value"
				/>
				{#if units}
					<select
						class="field w-auto flex-none text-sm"
						bind:value={changes.rows[index]!.unit}
						aria-label="Tempo unit"
					>
						<option value="bottom">{units.bottom}</option>
						<option value="dotted">{units.dotted}</option>
					</select>
				{/if}
			</div>
			<button
				class="link text-xs justify-self-start"
				type="button"
				onclick={() => changes.remove(index)}
			>
				Remove
			</button>
		</div>
	{:else}
		<p class="text-sm text-dim [&:empty]:hidden">{none}</p>
	{/each}
</div>
{#if changes.unitHint}<p class="mt-1 text-sm text-dim">{changes.unitHint}</p>{/if}
<datalist id="{uid}-time-signatures">
	{#each ["4/4", "3/4", "6/8", "2/4", "5/4", "7/8", "12/8"] as ts (ts)}
		<option value={ts}></option>
	{/each}
</datalist>
