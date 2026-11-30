<script lang="ts">
	import ChartHtml from "#lib/components/ChartHtml.svelte";
	import ChartPreview from "#lib/components/ChartPreview.svelte";
	import ChartReadout from "#lib/components/ChartReadout.svelte";
	import ChartScoreFile from "#lib/components/ChartScoreFile.svelte";
	import MarkdownDocEditor from "#lib/components/MarkdownDocEditor.svelte";
	import { saveDoc } from "#lib/remote/songs.remote.js";
	import type { ChartScoreFile as ScoreFile } from "#lib/server/songView.js";
	import type { ChartColumns } from "#lib/val/ChartColumnsSchema.js";
	import type { SongDocSaveKind } from "#lib/val/SongDocKindSchema.js";
	import type { MarkdownEditorState } from "@kevinpeckham/woof-editor";
	import { refreshAll } from "$app/navigation";
	import type { Snippet } from "svelte";

	/**
	 * One song document (chart, lyrics or notes) in the documents panel:
	 * the rendered HTML to read, and, when `editing`, the same editor the
	 * full-page route uses, saving through the same remote form, without
	 * leaving the song, in its "embedded" mode (autosave, no header or
	 * shading: the tab names the document, the panel frames it, its ⋯ menu
	 * picks the `view`, and the check button or Escape close through close()).
	 * Render one at a time — the remote form attaches to a single <form>.
	 */
	interface Props {
		songId: string;
		kind: SongDocSaveKind;
		label: string;
		hint: string;
		/** The document's markdown (for the editor). */
		markdown: string;
		/** Its rendered, sanitized HTML (for reading). */
		html: string;
		version: number;
		canEdit: boolean;
		editing?: boolean;
		/** Rendered above the document, e.g. an AI draft. */
		above?: Snippet;
		/** An empty document in place of "Write it.", handed the call that opens the editor (the chart's three ways to fill it). */
		empty?: Snippet<[() => void]>;
		/** The editor pane to show while editing; the page's panel menu sets it. */
		view?: "rendered" | "markdown";
		/** Monospace in every view (chord grids line up); the page's panel menu toggles it. */
		mono?: boolean;
		/** Keep the text on the page instead of saving it (the front page's demo): called with the markdown on every save. */
		onlocalsave?: (markdown: string) => Promise<void> | void;
		/** The song's tempo and meter at 0:00 (`chartDefaults`): given for the chart, a readout of what the chart parser reads shows under it. */
		chartDefaults?: { tempo: number | null; meter: string | null };
		/** The chart's spelling (the Chords view's menu): Nashville or Roman numerals, or null for chord names. */
		numerals?: "nashville" | "roman" | null;
		/** The grid's bar numbers (the toolbar's Bar numbers menu): `played` counts repeats and jumps out, null for written. */
		barNumbers?: "played" | null;
		/** The chart drawn in another key (the Chords view's Key menu), null in the original key; the editor's preview stays in the original. */
		chartText?: string | null;
		/** The chart's background in place of the look's paper (`--barmark-paper`); null for the look's own. */
		chartPaper?: string | null;
		/** The PDF or image the chart was read from: the chart's Score view shows it (`ChartScoreFile`). */
		scoreFile?: ScoreFile | null;
		/** The chart's view, the toolbar's Grid / Score: the element draws it, or the score file shows. */
		chartView?: "grid" | "score";
		/** The view the chart element now shows (it falls back to the grid when the score cannot be drawn). */
		onchartview?: (view: "grid" | "score") => void;
		/** How the chart sizes its columns: the editor's preview draws it the way the saved chart is drawn. */
		chartColumns?: ChartColumns;
	}

	let {
		songId,
		kind,
		label,
		hint,
		markdown,
		html,
		version,
		canEdit,
		editing = $bindable(false),
		above,
		empty = writeIt,
		view = "rendered",
		mono = false,
		onlocalsave,
		chartDefaults,
		numerals = null,
		barNumbers = null,
		chartText = null,
		chartPaper = null,
		scoreFile = null,
		chartView = "grid",
		onchartview,
		chartColumns,
	}: Props = $props();

	const fields = saveDoc.fields;
	let editor = $state<MarkdownEditorState | null>(null);
	/** The chart readout's text: the editor's as it is typed (`markdownCurrent` is state), else the saved text. */
	let readoutText = $derived(editing ? (editor?.markdownCurrent ?? markdown) : markdown);
	let readoutDefaults = $derived(kind === "chart" ? chartDefaults : undefined);
	let readBox = $derived(
		`h-full min-h-full max-h-[70vh] overflow-y-auto bg-blue-300/5 chart-body border rounded-md border-current/40 px-6 pt-12 xl:pt-8 pb-8 ${mono ? "font-mono" : ""}`,
	);
	/** The version the editor works from: the prop's, until a save here moves it on (a writable derived: a new prop value wins again). */
	let savedVersion = $derived(version);
	let confirmEmpty = $state(false);
	let saveError = $state<string | null>(null);
	let formEl = $state<HTMLFormElement | null>(null);

	// close() waits for the save it starts; the resolver is kept until that
	// save reports back.
	let closeResolve: (() => void) | null = null;
	/**
	 * Save what is unsaved, then leave edit mode. Resolves once the save has
	 * reported (at once when there is nothing to save); a refused save (an
	 * emptied document) keeps the editor open with the message.
	 */
	export async function close(): Promise<void> {
		// The WYSIWYG writes its markdown on a 250 ms debounce: let the last keystrokes land.
		await new Promise((r) => setTimeout(r, 300));
		if (onlocalsave) {
			await saveLocal();
			editing = false;
			return;
		}
		if (!editor?.hasEdits || !formEl) {
			editing = false;
			return;
		}
		await new Promise<void>((resolve) => {
			closeResolve = resolve;
			formEl?.requestSubmit();
		});
	}
	/** The demo's save: hand the markdown to the page, which keeps it in memory. */
	async function saveLocal() {
		if (!onlocalsave || !editor) return;
		await onlocalsave(editor.markdownCurrent);
		editor.markAsSaved();
		savedVersion += 1;
	}
	function settleClose(saved: boolean) {
		if (!closeResolve) return;
		if (saved) editing = false;
		closeResolve();
		closeResolve = null;
	}

	const enhanced = saveDoc.enhance(async ({ submit }) => {
		saveError = null;
		const sent = editor?.markdownCurrent;
		await submit();
		const issues = fields.allIssues();
		const result = saveDoc.result;
		if (issues?.length) {
			saveError = issues.map((i) => i.message).join(" ");
			settleClose(false);
			return;
		}
		if (result && "needsConfirm" in result) {
			saveError = result.error ?? "Save refused; save again to confirm.";
			confirmEmpty = true;
			settleClose(false);
			return;
		}
		if (result && "version" in result) {
			// Edits typed while the save was in flight stay unsaved (autosave sends them next).
			if (editor && editor.markdownCurrent === sent) editor.markAsSaved();
			savedVersion = result.version;
			confirmEmpty = false;
			// The page re-renders the document's HTML from what was saved.
			await refreshAll();
			settleClose(true);
		}
	});
</script>

<!-- The edit-mode badge, anchored to the box's corner, clear of the text. -->
{#snippet badge(text: string)}
	<div class="pointer-events-none absolute right-6 bottom-4" aria-hidden="true">
		<span
			class="rounded border border-current/40 bg-oxford px-2 py-1 text-11px font-600 tracking-wider uppercase text-dim"
		>
			{text}
		</span>
	</div>
{/snippet}

<!-- The chart drawn as it is typed, under the source (barmark is plain text; the drawing is its rendered view). -->
{#snippet chartPreview()}
	{#if kind === "chart"}
		<div class="mt-6 border-t border-current/20 pt-6">
			<ChartPreview
				text={editor?.markdownCurrent ?? markdown}
				label="Chart preview"
				{numerals}
				{barNumbers}
				paper={chartPaper}
				columns={chartColumns}
			/>
		</div>
	{/if}
{/snippet}

{#snippet writeIt(write: () => void)}
	<p>
		No {kind === "mynotes" ? "notes of your own" : kind} yet.{#if canEdit}
			<button class="ml-1 link" type="button" onclick={write}>Write it.</button>
		{/if}
	</p>
{/snippet}

<!-- The document fills the panel; the chart readout, when there is one, takes its own row under it. -->
<div class="grid h-full min-h-full grid-rows-[minmax(0,1fr)_auto]">
	{#if editing && canEdit && onlocalsave}
		<!-- The demo's editor: the same editor, saving into the page's own state. -->
		<div class="relative h-full min-h-full">
			<div
				class="h-full min-h-full max-h-[70vh] overflow-y-auto bg-blue-300/5 border rounded-md border-current/40 px-6 pt-12 xl:pt-8 pb-16"
			>
				<MarkdownDocEditor
					bind:editor
					{markdown}
					docKey="demo/{songId}/{kind}"
					{label}
					{hint}
					backHref=""
					backLabel=""
					version={savedVersion}
					pending={false}
					confirmEmpty={false}
					saveError={null}
					mode="embedded"
					{view}
					{mono}
					plain={kind === "chart"}
					onsave={() => void saveLocal()}
					onclose={() => void close()}
				/>
				{@render chartPreview()}
			</div>
			{@render badge("Edit mode · demo")}
		</div>
	{:else if editing && canEdit}
		<!-- The box scrolls inside; the edit-mode badge is anchored to its corner, clear of the text. -->
		<div class="relative h-full min-h-full">
			<form
				bind:this={formEl}
				class="h-full min-h-full max-h-[70vh] overflow-y-auto bg-blue-300/5 border rounded-md border-current/40 px-6 pt-12 xl:pt-8 pb-16"
				{...enhanced}
			>
				<input {...fields.songId.as("hidden", songId)} />
				<input {...fields.kind.as("hidden", kind)} />
				<input {...fields.markdown.as("hidden", editor?.markdownCurrent ?? markdown)} />
				<input {...fields.confirmEmpty.as("hidden", confirmEmpty ? "true" : "false")} />
				<MarkdownDocEditor
					bind:editor
					{markdown}
					docKey="{songId}/{kind}"
					{label}
					{hint}
					backHref=""
					backLabel=""
					version={savedVersion}
					pending={!!saveDoc.pending}
					{confirmEmpty}
					{saveError}
					mode="embedded"
					{view}
					{mono}
					plain={kind === "chart"}
					onsave={() => formEl?.requestSubmit()}
					onclose={() => void close()}
				/>
				{@render chartPreview()}
			</form>
			{@render badge("Edit mode")}
		</div>
	{:else if html}
		<article class={readBox}>
			{@render above?.()}
			{#if kind === "chart"}
				<ChartScoreFile file={scoreFile} view={chartView}>
					<ChartHtml
						{html}
						{markdown}
						{numerals}
						{barNumbers}
						text={chartText}
						paper={chartPaper}
						view={chartView}
						onviewchange={onchartview}
					/>
				</ChartScoreFile>
			{:else}
				<!-- eslint-disable-next-line svelte/no-at-html-tags -- sanitized server-side in renderMarkdown -->
				{@html html}
			{/if}
		</article>
	{:else}
		<div class={readBox}>
			{@render above?.()}
			{@render empty(() => (editing = true))}
		</div>
	{/if}
	<ChartReadout markdown={readoutText} defaults={readoutDefaults} />
</div>
