<script lang="ts">
	import ContextMenu from "#lib/components/ContextMenu.svelte";
	import type { StemState } from "#lib/audio/types.js";
	import { MIDI_ACCEPT } from "#lib/constants/midiFormats.js";
	import { STEM_ACCEPT } from "#lib/constants/stemFormats.js";
	import { HEX_COLOR, STEM_TINTS, stemTintHex } from "#lib/constants/stemTints.js";
	import { deleteStem, removeStemMidi } from "#lib/remote/songs.remote.js";
	import type { StemActions } from "#lib/state/stemActions.svelte.js";
	import { saveAs } from "#lib/upload.js";
	import { formatBytes } from "#lib/utils/formatBytes.js";
	import { formatKhz } from "#lib/utils/formatKhz.js";

	/** The database row behind a player stem: its file, size and MIDI file. */
	import { stemDetailsLine } from "#lib/utils/stemDetailsLine.js";
	import StemNotesPanel from "#lib/components/StemNotesPanel.svelte";
	import { STEM_DETAIL_MAX } from "#lib/val/SongSchema.js";
	interface StemMenuRow {
		url: string;
		filename: string;
		sizeBytes: number;
		sampleRate: number | null;
		midiUrl: string | null;
		midiFilename: string | null;
		/** What the stem is and who played it (docs/stem-engine.md, "A stem's details"); empty when not given. */
		instrument: string;
		player: string;
		/** The band's notes on it; the page sends them to members only, empty otherwise. */
		notes: string;
	}

	/**
	 * A stem row's ⋯ menu on the song page: the file's details, the downloads,
	 * and for a member the MIDI file, Rename, the tint, Upload new version and
	 * Remove (docs/song-page.md, step 7).
	 */
	interface Props {
		stem: StemState;
		/** The stem's database row; no menu without one. */
		row: StemMenuRow | undefined;
		actions: StemActions;
		canEdit: boolean;
		/** A member of the song's band, who may read a stem's notes (an editor is one). */
		member?: boolean;
	}
	let { stem, row, actions, canEdit, member = canEdit }: Props = $props();
	let notesPanel = $state<StemNotesPanel | null>(null);
	/** The Notes item: to write them for who may edit, to read them for a member when there are some, absent otherwise. */
	const notesItem = $derived(canEdit ? "Notes…" : member && row?.notes ? "Notes" : "");
	/**
	 * Opens the notes' panel on its own, the menu closed first. Opened from
	 * a button inside the menu it would be the menu's child, and the menu
	 * closes when focus leaves it for the panel's text, taking the panel with
	 * it (FINDINGS.md).
	 */
	function openNotes(item: HTMLElement) {
		(item.closest("[popover]") as HTMLElement | null)?.hidePopover();
		notesPanel?.open();
	}
	/** A field left: saved; a name that was not saved (left empty) goes back to what it was. */
	async function leave(
		el: HTMLInputElement,
		was: string,
		save: (typed: string) => Promise<boolean>,
	) {
		if (!(await save(el.value)) && !el.value.trim()) el.value = was;
	}
	let job = $derived(actions.replacing[stem.id]);
	let remove = $derived(deleteStem.for(stem.id));
	let dropMidi = $derived(removeStemMidi.for(stem.id));
	let midi = $derived(actions.midiJobs[stem.id]);
	/** The stem wears a color of its own, not one of the presets. */
	const custom = $derived(HEX_COLOR.test(stem.tint ?? ""));
	/** A tint swatch: 20 px for a mouse, 24 px for a finger (the menu widens to hold ten of them). */
	const SWATCH = "h-5 w-5 shrink-0 rounded-full media-touch:h-6 media-touch:w-6";
	/** Any color's swatch before one is chosen: the palette's hues around the wheel, as Dawn's. */
	const ANY_COLOR = "conic-gradient(#c98a9c, #d2bc8f, #95b59a, #7fb2c2, #a99bc9, #c98a9c)";
</script>

{#if row}
	<!-- The menu as a ContextMenu (a native popover on the top layer, anchored to the button), so the next
	     row never covers it (Kevin); the body is one snippet item, as the Studio's track effects are. -->
	{#snippet stemMenuBody()}
		<!-- Three sections, a rule between them (Kevin, 2026-11-30): what the stem is, what can be done with it, its tint. -->
		<div
			class="w-64 max-w-[calc(100vw-1.5rem)] px-1 media-touch:w-72 text-sm [&>section+section]:(mt-2 border-t border-current/15 pt-2)"
		>
			<section aria-label="{stem.label}: details">
				{@render details(row)}
				{@render about(row)}
			</section>
			<section aria-label="{stem.label}: actions">
				{@render downloads(row)}
				{#if notesItem}
					<!-- Notes get a panel of their own: they run longer than a menu holds (Kevin, 2026-11-30). -->
					<button
						class="flex w-full items-center rounded px-3 py-1.5 text-left hover:bg-white/10"
						type="button"
						onclick={(e) => openNotes(e.currentTarget)}
					>
						<span class="i-ph-note-pencil mr-2" aria-hidden="true"></span>{notesItem}
					</button>
				{/if}
				{#if canEdit}
					{@render midiItems(row)}
					{@render fileItems()}
				{/if}
				{#if job?.error}<p class="px-3 py-1 text-xs text-red-400">{job.error}</p>{/if}
			</section>
			{#if canEdit}<section>{@render tintGroup()}</section>{/if}
		</div>
	{/snippet}
	<ContextMenu
		ariaLabel="{stem.label}: options"
		title="{stem.label}: options"
		clearButtonBaseClasses={true}
		buttonClasses="device-fader-menu-button-sm"
		iconClass="i-ph-dots-three-bold"
		position="bottom right"
		popoverClasses="!max-h-[calc(100vh-2rem)] overflow-y-auto"
		items={[{ id: "stem", kind: "snippet", snippet: stemMenuBody }]}
	/>
	<!-- The notes' panel (StemNotesPanel): outside the menu, opened by script once the menu has closed. -->
	<StemNotesPanel
		bind:this={notesPanel}
		label={stem.label}
		notes={row.notes}
		{canEdit}
		onsave={(text) => actions.saveNotes(stem.id, text)}
	/>
{/if}

<!-- What the stem is: fields that save as they are left for who may edit, a line of text for everyone else. -->
{#snippet details(row: StemMenuRow)}
	{#if canEdit}
		<div class="grid gap-1.5 px-3 pt-1.5 pb-1">
			{@render field("Name", stem.label, "", (typed) =>
				actions.renameTo(stem.id, stem.label, typed),
			)}
			{@render field("Instrument", row.instrument, "Bass guitar", (typed) =>
				actions.setDetail(stem.id, "instrument", typed),
			)}
			{@render field("Player", row.player, "Who played it", (typed) =>
				actions.setDetail(stem.id, "player", typed),
			)}
		</div>
	{:else}
		<div class="px-3 pt-1.5 [&:empty]:hidden">{stemDetailsLine(row)}</div>
	{/if}
{/snippet}

{#snippet field(
	label: string,
	value: string,
	placeholder: string,
	save: (typed: string) => Promise<boolean>,
)}
	<label class="grid grid-cols-[5rem_1fr] items-center gap-2 text-xs text-dim">
		{label}
		<input
			class="field min-w-0 py-1 text-sm"
			{value}
			{placeholder}
			maxlength={STEM_DETAIL_MAX}
			autocomplete="off"
			onchange={(e) => void leave(e.currentTarget, value, save)}
			onkeydown={(e) => {
				if (e.key === "Enter") e.currentTarget.blur();
			}}
		/>
	</label>
{/snippet}

{#snippet about(row: StemMenuRow)}
	<!-- The whole file name, on as many lines as it needs: a long one cut short said too little. -->
	<div class="break-words px-3 py-1.5 text-xs text-dim">
		{row.filename} · {formatBytes(row.sizeBytes)}{row.sampleRate
			? ` · ${formatKhz(row.sampleRate)} kHz`
			: ""}
	</div>
{/snippet}

{#snippet downloads(row: StemMenuRow)}
	<button
		class="flex w-full items-center rounded px-3 py-1.5 text-left hover:bg-white/10"
		type="button"
		onclick={() => saveAs(row.url, row.filename)}
	>
		<span class="i-ph-download-simple mr-2" aria-hidden="true"></span>Download Stem
	</button>
	{#if row.midiUrl && row.midiFilename}
		<button
			class="flex w-full items-center rounded px-3 py-1.5 text-left hover:bg-white/10"
			type="button"
			onclick={() => saveAs(row.midiUrl ?? "", row.midiFilename ?? "stem.mid")}
		>
			<span class="i-ph-music-notes mr-2" aria-hidden="true"></span>Download MIDI
		</button>
	{/if}
{/snippet}

{#snippet midiItems(row: StemMenuRow)}
	<label
		class="flex w-full items-center cursor-pointer rounded px-3 py-1.5 text-left hover:bg-white/10"
	>
		<span class="i-ph-file-plus mr-2" aria-hidden="true"></span>{midi && !midi.error
			? `Uploading MIDI ${Math.round(midi.percent)}%`
			: row.midiUrl
				? "Replace MIDI"
				: "Upload MIDI"}
		<input
			class="sr-only"
			type="file"
			accept={MIDI_ACCEPT}
			disabled={!!midi && !midi.error}
			onchange={(e) => actions.uploadMidi(stem.id, e.currentTarget)}
		/>
	</label>
	{#if row.midiUrl}
		<form
			{...dropMidi.enhance(async ({ submit }) => {
				if (!confirm(`Remove the MIDI file for "${stem.label}"?`)) return;
				await submit();
			})}
		>
			<input {...dropMidi.fields.id.as("hidden", stem.id)} />
			<button
				class="flex w-full items-center rounded px-3 py-1.5 text-left hover:bg-white/10"
				disabled={!!dropMidi.pending}
			>
				<span class="i-ph-file-x mr-2" aria-hidden="true"></span>{dropMidi.pending
					? "Removing…"
					: "Remove MIDI"}
			</button>
		</form>
	{/if}
	{#if midi?.error}<p class="px-3 py-1 text-xs text-red-400">{midi.error}</p>{/if}
{/snippet}

{#snippet tintGroup()}
	<!-- The row's tint (constants/stemTints.ts): the palette as swatches, none first, any color last; shared with the song. -->
	<div class="px-2 py-1.5" role="group" aria-label="{stem.label}: tint">
		<!-- Named for a screen reader; the swatches say it to the eye. -->
		<div class="sr-only">Tint</div>
		<!-- One row, never wrapped: no tint, the eight presets and any color, spread across the menu (Kevin, 2026-11-30).
		     Ten swatches of 20 px fit the menu's 256 px; for a finger they grow to 24 px and the menu to 288 px. -->
		<div class="flex justify-between gap-0.5">
			<button
				type="button"
				class="{SWATCH} border {stem.tint
					? 'border-white/30 hover:border-white/70'
					: 'border-white ring-1 ring-white/60'} bg-blue-300/60"
				aria-label="No tint"
				aria-pressed={!stem.tint}
				title="No tint (the player's blue)"
				onclick={() => actions.tint(stem.id, null)}
			></button>
			{#each STEM_TINTS as t (t.id)}
				<button
					type="button"
					class="{SWATCH} border {stem.tint === t.id
						? 'border-white ring-1 ring-white/60'
						: 'border-white/30 hover:border-white/70'}"
					style:background-color={t.hex}
					aria-label="Tint {t.name}"
					aria-pressed={stem.tint === t.id}
					title={t.name}
					onclick={() => actions.tint(stem.id, t.id)}
				></button>
			{/each}
			<!-- Any color, as a Dawn track has (docs/multitrack-recorder.md "Track colors"): a round swatch over the browser's
			     color picker that wears the color once one is chosen. A drag previews on the row; the committed color saves. -->
			<label
				class="{SWATCH} relative overflow-hidden border cursor-pointer {custom
					? 'border-white ring-1 ring-white/60'
					: 'border-white/30 hover:border-white/70'}"
				style:background={custom ? stem.tint : ANY_COLOR}
				title={custom ? `Any color (${stem.tint})` : "Any color"}
				data-chosen={custom}
			>
				<input
					type="color"
					class="absolute -inset-2 h-[calc(100%+1rem)] w-[calc(100%+1rem)] cursor-pointer opacity-0"
					aria-label="Any color"
					value={stemTintHex(stem.tint) ?? "#7fb2c2"}
					oninput={(e) =>
						actions.preview(stem.id, e.currentTarget.value.toLowerCase(), stem.tint ?? null)}
					onchange={(e) => actions.tint(stem.id, e.currentTarget.value.toLowerCase())}
				/>
			</label>
		</div>
	</div>
{/snippet}

{#snippet fileItems()}
	<label
		class="flex w-full items-center cursor-pointer rounded px-3 py-1.5 text-left hover:bg-white/10"
	>
		<span class="i-ph-upload-simple mr-2" aria-hidden="true"></span>{job
			? job.stage === "uploading"
				? `Uploading ${Math.round(job.percent)}%`
				: job.stage
			: "Upload new version"}
		<input
			class="sr-only"
			type="file"
			accept={STEM_ACCEPT}
			disabled={!!job}
			onchange={(e) => actions.replace(stem.id, e.currentTarget)}
		/>
	</label>
	<form
		{...remove.enhance(async ({ submit }) => {
			if (!confirm(`Remove "${stem.label}" and its file?`)) return;
			await submit();
		})}
	>
		<input {...remove.fields.id.as("hidden", stem.id)} />
		<button
			class="flex w-full items-center rounded px-3 py-1.5 text-left text-red-400 hover:bg-white/10"
			disabled={!!remove.pending}
		>
			<span class="i-ph-trash mr-2" aria-hidden="true"></span>{remove.pending
				? "Removing…"
				: "Remove"}
		</button>
	</form>
{/snippet}
