<script lang="ts">
	import type { TimeWindow } from "#lib/audio/timeView.svelte.js";
	import CommentTimeline from "#lib/components/CommentTimeline.svelte";
	import ContextMenu from "#lib/components/ContextMenu.svelte";
	import PointerMenu from "#lib/components/PointerMenu.svelte";
	import StemPlayer from "#lib/components/StemPlayer.svelte";
	import type { ComponentProps } from "svelte";
	import type { DemoComment } from "#lib/constants/demoComments.js";
	import type { StemEngine } from "#lib/audio/engine.svelte.js";
	import type { StemState } from "#lib/audio/types.js";
	import type { SongView } from "#lib/server/songView.js";
	import { saveAs } from "#lib/upload.js";
	import { formatBytes } from "#lib/utils/formatBytes.js";
	import { formatDate } from "#lib/utils/formatDate.js";
	import { formatTime } from "#lib/utils/formatTime.js";
	import { parseTime } from "#lib/utils/parseTime.js";
	import { notify } from "#lib/state/notifications.svelte.js";

	/**
	 * The song page's player and download row for a visitor, as the home
	 * page's demo: transport, waveforms, mute/solo/faders, the stem downloads,
	 * both mixes, the zip of stems and the demo recordings. Nothing here edits.
	 * A visitor has not asked for this song, so nothing of it is fetched until
	 * they reach for the player (`loadOn="intent"`: a click, keyboard focus, a
	 * mouse that stays over it, or Play, which then plays once the song is
	 * in), and then it streams where the browser can (`streaming="always"`,
	 * whatever the site's setting for song pages), so Play does not wait for
	 * the whole song (docs/stem-streaming.md, "The home demo"). A listener who
	 * chose buffered in this browser still gets buffered.
	 */
	interface Props {
		view: SongView;
		/** The song's own page. */
		href: string;
		/** The demo's comments (examples plus the visitor's own); shared with the documents demo. */
		comments: DemoComment[];
		/** Space and Home drive the transport; the home page turns it off while the drum machine is the demo in view. */
		keyboard?: boolean;
	}
	let { view, href, comments = $bindable(), keyboard = true }: Props = $props();
	let located = $derived(
		comments
			.filter((c) => c.at !== null)
			.map((c) => ({ id: c.id, title: c.title, at: c.at ?? 0 }))
			.sort((a, b) => a.at - b.at),
	);

	// A comment lives in this page only: no request, no row, gone on reload.
	let commentPanel = $state<HTMLDivElement | null>(null);
	let draft = $state({ title: "", body: "", at: "" });
	let draftError = $state<string | null>(null);
	function openComment(at = "") {
		draft = { title: "", body: "", at };
		draftError = null;
		commentPanel?.showPopover();
	}
	function postComment(e: SubmitEvent) {
		e.preventDefault();
		let at: number | null = null;
		if (draft.at.trim()) {
			at = parseTime(draft.at.trim());
			if (at === null) {
				draftError = "Position as m:ss, like 1:24";
				return;
			}
		}
		comments = [
			...comments,
			{
				id: `mine-${Date.now()}`,
				authorName: "You",
				title: draft.title.trim(),
				body: draft.body.trim(),
				at,
				createdAt: new Date(),
				mine: true,
			},
		];
		commentPanel?.hidePopover();
		notify("Comment added to the demo (it lives on this page only)");
	}
	function removeComment(id: string) {
		comments = comments.filter((c) => c.id !== id);
	}
	let song = $derived(view.song);
	let stemRows = $derived(new Map(song.stems.map((s) => [s.id, s])));
	let engine = $state<StemEngine | null>(null);
	/** Where the Comments row was ⌘-clicked, Ctrl-clicked or right-clicked: the menu at the pointer, as a stem's waveform has. */
	let timelineAt = $state<{ seconds: number; x: number; y: number } | null>(null);
	function timelineItems(seconds: number): ComponentProps<typeof PointerMenu>["items"] {
		return [
			{
				label: "Seek here",
				iconClass: "i-ph-skip-forward",
				action: () => engine?.seek(seconds),
			},
			{
				label: "Comment here",
				iconClass: "i-ph-hands-clapping-bold",
				action: () => openComment(formatTime(seconds, 0)),
			},
		];
	}
</script>

<div class="grid gap-3">
	<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
		<h3 class="text-18px font-700">
			<a class="hover:text-accent" {href}>{song.title}</a>
			<span class="ml-2 text-13px font-400 opacity-70">v{song.version} · {song.project.name}</span>
		</h3>
		<a
			class="text-14px underline underline-offset-4 opacity-90 flex items-center gap-2 hover-text-accent hover-opacity-100"
			{href}
		>
			<span class="">Song Page</span> <span class="inline-flex i-ph-arrow-right"></span>
		</a>
	</div>
	{#if view.manifest.stems.length > 0}
		<StemPlayer
			manifest={view.manifest}
			{stemMenu}
			sections={song.sections}
			changes={song.changes}
			startAt={song.startAt}
			endAt={song.endAt}
			fps={song.frameRate}
			onengine={(e) => (engine = e)}
			songId={song.id}
			showStatus={false}
			streaming="always"
			loadOn="intent"
			{keyboard}
			contextItems={(_stem, seconds) => [
				{
					label: "Comment here",
					iconClass: "i-ph-hands-clapping-bold",
					action: () => openComment(formatTime(seconds, 0)),
				},
			]}
			{afterRows}
		>
			{#snippet errorHint()}
				A stem's file could not be loaded.
			{/snippet}
		</StemPlayer>
	{:else}
		<p class="text-sm text-dim">No stems yet.</p>
	{/if}
</div>

{#snippet afterRows(inView: TimeWindow)}
	{#if engine}
		<CommentTimeline
			{engine}
			view={inView}
			comments={located}
			card={commentCard}
			canComment
			oncontext={(seconds, x, y) => (timelineAt = { seconds, x, y })}
		/>
		<PointerMenu
			at={timelineAt}
			items={timelineAt ? timelineItems(timelineAt.seconds) : []}
			ariaLabel="Actions at this spot in the song"
		/>
	{/if}
{/snippet}

{#snippet commentCard(id: string)}
	{@const c = comments.find((x) => x.id === id)}
	{#if c}
		<h3 class="font-600">{c.title}</h3>
		<p class="mt-1 text-12px opacity-70">
			{c.authorName} · {formatDate(c.createdAt)}{#if c.at !== null}
				· {formatTime(c.at)}
			{/if}
		</p>
		<p class="mt-2 whitespace-pre-line">{c.body}</p>
		<div class="mt-3 flex gap-3 text-12px">
			{#if c.at !== null}
				<button type="button" class="link-dim" onclick={() => engine?.seek(c.at ?? 0)}>
					Go to
				</button>
			{/if}
			{#if c.mine}
				<button type="button" class="link-dim" onclick={() => removeComment(c.id)}>Delete</button>
			{/if}
		</div>
	{/if}
{/snippet}

<!-- The demo's comment form: what members get, minus the saving. -->
<div
	id="demo-comment"
	popover="auto"
	bind:this={commentPanel}
	class="m-auto max-h-[calc(100vh-2rem)] overflow-y-auto w-[min(32rem,calc(100vw-2rem))] rounded-md border border-white/15 bg-oxford p-6 text-neutral-100 shadow-2xl shadow-black/60 [&::backdrop]:bg-black/60"
>
	<div class="mb-4 flex items-center justify-between gap-4">
		<h2 class="heading-2 mb-0">Add a comment</h2>
		<button
			class="button button-xs"
			type="button"
			popovertarget="demo-comment"
			popovertargetaction="hide"
		>
			Close
		</button>
	</div>
	<p class="mb-3 text-sm opacity-80">
		Try it: this is the form members use. On the demo a comment lives on this page only and is gone
		when you leave.
	</p>
	<form class="grid gap-3" onsubmit={postComment}>
		<label class="block">
			<span class="text-sm opacity-80">Title</span>
			<input class="mt-1 field" type="text" bind:value={draft.title} required maxlength="120" />
		</label>
		<label class="block">
			<span class="text-sm opacity-80">Comment</span>
			<textarea
				class="mt-1 field text-sm"
				rows="4"
				bind:value={draft.body}
				required
				maxlength="2000"
			></textarea>
		</label>
		<label class="block">
			<span class="text-sm opacity-80">
				Position <span class="opacity-60">(optional, m:ss)</span>
			</span>
			<span class="mt-1 flex items-center gap-2">
				<input
					class="field font-mono text-sm"
					type="text"
					placeholder="1:24"
					bind:value={draft.at}
				/>
				<button
					class="button button-xs shrink-0"
					type="button"
					disabled={!engine || engine.status !== "ready"}
					onclick={() => (draft.at = formatTime(engine?.position ?? 0, 0))}
				>
					Playhead
				</button>
			</span>
		</label>
		{#if draftError}<p class="text-sm text-red-400" role="alert">{draftError}</p>{/if}
		<button class="button-accent justify-self-start">Add comment</button>
	</form>
</div>

{#snippet stemMenu(stem: StemState)}
	{@const row = stemRows.get(stem.id)}
	{#if row}
		<!-- The menu as a ContextMenu (a native popover on the top layer, anchored to the button), so the next
		     row never covers it, as the song page's is (Kevin: the demo kept the old dropdown). -->
		{#snippet stemMenuBody()}
			<div class="w-56 px-1 text-sm">
				<div class="truncate px-3 py-1.5 text-xs text-dim">
					{row.filename} · {formatBytes(row.sizeBytes)}
				</div>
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
			</div>
		{/snippet}
		<ContextMenu
			ariaLabel="{stem.label}: options"
			title="{stem.label}: options"
			clearButtonBaseClasses={true}
			buttonClasses="device-fader-menu-button-sm"
			iconClass="i-ph-dots-three-bold"
			position="bottom left"
			popoverClasses="!max-h-[calc(100%-0.5rem)] overflow-y-auto"
			items={[{ id: "stem", kind: "snippet", snippet: stemMenuBody }]}
		/>
	{/if}
{/snippet}
