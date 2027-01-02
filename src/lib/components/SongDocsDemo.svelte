<script lang="ts">
	import { onMount } from "svelte";
	import SongDocPanel from "#lib/components/SongDocPanel.svelte";
	import SongDocsDemoChartTools from "#lib/components/SongDocsDemoChartTools.svelte";
	import SongDocsDemoComments from "#lib/components/SongDocsDemoComments.svelte";
	import type { DemoComment } from "#lib/constants/demoComments.js";
	import type { SongView } from "#lib/server/songView.js";
	import { renderPreview } from "#lib/remote/markdown.remote.js";
	import { notify } from "#lib/state/notifications.svelte.js";
	import { errorMessage } from "#lib/utils/errorMessage.js";
	import { ChordDialectChoice } from "#lib/state/chordDialect.svelte.js";

	/**
	 * The song page's documents panel for a visitor, as the home page's
	 * second demo: the chart, lyrics and notes as members wrote them, and the
	 * comments. The editing is real, the saving is not: edits live in this
	 * page and are gone on reload.
	 */
	interface Props {
		view: SongView;
		href: string;
		/** The demo's comments (examples plus the visitor's own), shared with the player demo. */
		comments: DemoComment[];
		onremove?: (id: string) => void;
	}
	let { view, href, comments, onremove }: Props = $props();
	const PANELS = ["chart", "lyrics", "notes", "comments"] as const;
	type Panel = (typeof PANELS)[number];
	const LABELS: Record<Panel, string> = {
		chart: "Chart",
		lyrics: "Lyrics",
		notes: "Notes",
		comments: "Comments",
	};
	let panel = $state<Panel>("chart");
	/** How the chart spells chords, the same remembered choice as the song page. */
	const spelling = new ChordDialectChoice();
	onMount(() => spelling.load());
	/** The chart's Grid / Score, this page's choice. */
	let chartView = $state<"grid" | "score">("grid");
	/** The chart readout's defaults: the demo carries no song settings, and a tempo in the chart's own text wins over these. */
	const DEMO_CHART_DEFAULTS = { tempo: 120, meter: "4/4" };
	/** The phone's document picker (a <details>): closed on a choice, a click elsewhere or Escape. */
	let pickerEl = $state<HTMLDetailsElement | null>(null);
	function closePicker(e: Event) {
		if (pickerEl?.open && !(e.type === "pointerdown" && pickerEl.contains(e.target as Node))) {
			pickerEl.open = false;
		}
	}
	let song = $derived(view.song);
	let doc = $derived(panel === "comments" ? "chart" : panel);
	type Doc = Exclude<Panel, "comments">;
	/** The visitor's edits, by document; a document without one shows the song's own text. Gone on reload. */
	let edits = $state<Partial<Record<Doc, { markdown: string; html: string; version: number }>>>({});
	let docs = $derived<Record<Doc, { markdown: string; html: string; version: number }>>({
		chart: edits.chart ?? {
			markdown: song.chartMarkdown,
			html: view.docs.chart,
			version: song.chartVersion,
		},
		lyrics: edits.lyrics ?? {
			markdown: song.lyricsMarkdown,
			html: view.docs.lyrics,
			version: song.lyricsVersion,
		},
		notes: edits.notes ?? {
			markdown: song.notesMarkdown,
			html: view.docs.notes,
			version: song.notesVersion,
		},
	});
	let editing = $state(false);
	let docPanel = $state<SongDocPanel | null>(null);
	async function keepLocal(kind: Doc, markdown: string) {
		try {
			const html = await renderPreview({ markdown, kind: kind === "chart" ? "chart" : "text" });
			edits[kind] = { markdown, html, version: docs[kind].version + 1 };
			notify("Saved on this page only; a reload brings the song's own text back");
		} catch (e) {
			notify(errorMessage(e), { kind: "error" });
		}
	}
	async function showPanel(kind: Panel) {
		if (editing) await docPanel?.close();
		panel = kind;
	}
</script>

<svelte:window
	onpointerdown={closePicker}
	onkeydown={(e) => {
		if (e.key === "Escape") closePicker(e);
	}}
/>

<!-- A container: the panel is half the page from lg, so its tools size to it, not the viewport. -->
<div
	class="@container grid gap-2 grid-cols-1 place-content-[start_stretch] max-w-full relative min-h-540px"
>
	{#if panel === "comments"}
		<SongDocsDemoComments {comments} {onremove} />
	{:else}
		{#key doc}
			<SongDocPanel
				bind:this={docPanel}
				songId={song.id}
				kind={doc}
				label={LABELS[doc]}
				hint="Try the editor: changes stay on this page and vanish on reload."
				markdown={docs[doc].markdown}
				html={docs[doc].html}
				version={docs[doc].version}
				canEdit
				bind:editing
				onlocalsave={(md) => keepLocal(doc, md)}
				chartDefaults={DEMO_CHART_DEFAULTS}
				numerals={spelling.numerals}
				{chartView}
				onchartview={(v) => (chartView = v)}
			/>
		{/key}
	{/if}
	<!-- Flush with the panel's top, as the song page's toolbar is: the read box's top padding (32px from xl) holds one row of buttons, and a lower row sat on the chart's paper (Kevin, 2026-11-14). -->
	<div class="absolute top-0 right-3 flex items-stretch gap-3">
		{#if panel === "chart"}
			<SongDocsDemoChartTools
				{spelling}
				{editing}
				view={chartView}
				onpick={(v) => (chartView = v)}
			/>
		{/if}
		<!-- A dropdown in a narrow panel (our own, so it opens downward), the segmented control once the panel is wide enough for it beside the chart tools (@2xl, 672px). -->
		<details class="relative @2xl:hidden" bind:this={pickerEl}>
			<summary
				class="button button-xs flex items-center gap-2 list-none [&::-webkit-details-marker]:hidden"
				aria-label="Document"
			>
				{LABELS[panel]}
				<span class="i-ph-caret-down text-10px" aria-hidden="true"></span>
			</summary>
			<div
				class="absolute top-full left-0 z-20 mt-1 min-w-40 rounded border border-white/15 bg-oxford p-1 text-sm shadow-lg"
				role="menu"
			>
				{#each PANELS as kind (kind)}
					<button
						class="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-white/10"
						type="button"
						role="menuitemradio"
						aria-checked={panel === kind}
						onclick={() => {
							if (pickerEl) pickerEl.open = false;
							void showPanel(kind);
						}}
					>
						<span class="i-ph-check {panel === kind ? '' : 'invisible'}" aria-hidden="true"></span
						>{LABELS[kind]}
					</button>
				{/each}
			</div>
		</details>
		<div
			class="hidden overflow-hidden rounded border border-white/15 items-center @2xl:flex"
			role="tablist"
			aria-label="Document"
		>
			{#each PANELS as kind, index (kind)}
				<button
					type="button"
					role="tab"
					aria-selected={panel === kind}
					class="{panel === kind
						? 'button button-xs bg-blue-300 text-oxford border-blue-300 hover-bg-blue-200 hover-border-blue-200'
						: 'button button-xs opacity-80 hover-bg-blue-200 hover-border-blue-200'} {index === 0
						? 'rounded-r-none border-r-none'
						: index === PANELS.length - 1
							? 'rounded-l-none'
							: 'rounded-none border-r-none'}"
					onclick={() => showPanel(kind)}
				>
					{LABELS[kind]}
				</button>
			{/each}
		</div>
		{#if panel !== "comments"}
			<!-- Edit / done, as on the song page; the demo keeps the text to itself. -->
			<button
				class="button button-xs flex items-center {editing
					? 'bg-blue-300 text-oxford border-blue-300'
					: ''}"
				type="button"
				title={editing ? `Done editing the ${doc}` : `Edit the ${doc} here (demo: not saved)`}
				aria-label={editing ? `Done editing the ${doc}` : `Edit the ${doc}`}
				aria-pressed={editing}
				onclick={async () => {
					if (editing) await docPanel?.close();
					else editing = true;
				}}
			>
				<span class={editing ? "i-ph-check" : "i-ph-pencil"}></span>
			</button>
		{/if}
		<a class="button button-xs flex items-center" {href} title="Open the song page">
			<span class="i-ph-arrow-square-out" aria-hidden="true"></span>
		</a>
	</div>
</div>
