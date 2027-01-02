<script lang="ts">
	import { mixWaveOf, type MixWaveSource } from "#lib/audio/mixWave.js";
	import { combinePeaks } from "#lib/audio/peaks.js";
	import Waveform from "#lib/components/Waveform.svelte";
	import type { Snippet } from "svelte";

	/**
	 * A row under the stems, on the stem-row grid: the mix's waveform (the
	 * stems summed, or their stored peaks combined until they are decoded)
	 * with an icon at each located comment. Zoomed in, the waveform draws
	 * from the mix's detail peaks when the player has them (audio/mixWave.ts).
	 * Clicking an icon marks that
	 * point on the waveform and opens a card anchored to the icon. A ⌘-click,
	 * Ctrl-click or right-click on the row asks the page for its menu, as a
	 * stem's waveform does, so a comment can start here too. The card's
	 * contents come from the page (`card` snippet) so it can offer edit and
	 * delete with the page's permissions and forms.
	 */
	export interface LocatedComment {
		id: string;
		title: string;
		at: number;
	}

	/** What the row needs of a player: the stem engine, or a mix's player (docs/mixes.md) with its one set of peaks and no stems. */
	export interface TimelineSource {
		duration: number;
		position: number;
		mixPeaks: number[];
		stems: { peaks: number[]; duration: number; waveUrl?: string | null }[];
		/** The stem engine's, for the zoomed row's detail (audio/mixWave.ts); a mix's player has neither. */
		mode?: MixWaveSource["mode"];
		mixWave?: MixWaveSource["mixWave"];
		/** `deselect`: the stem engine also lets go of its selection (a click on the row); a mix's player has none to let go of. */
		seek: (seconds: number, opts?: { deselect?: boolean }) => void;
		/** The selected stretch (the stem engine's loop), shown as a band and set by a drag; a mix's player has neither. */
		loop?: { start: number; end: number } | null;
		setLoop?: (region: { start: number; end: number } | null) => void;
		/** The drag that selected a stretch has ended: the stem engine sends its playhead to the stretch's start; the other players stay where they are. */
		goToSelection?: () => void;
	}

	interface Props {
		engine: TimelineSource;
		comments: LocatedComment[];
		card: Snippet<[string]>;
		/** A member: the row explains how to add a comment when it has none. */
		canComment?: boolean;
		dimWaveform?: boolean;
		/** ⌘-click, Ctrl-click or right-click on the row: the spot in seconds and the pointer, for the page's menu (Seek here, Comment here). */
		oncontext?: (seconds: number, x: number, y: number) => void;
		showTip?: boolean;
		/** The row's label; empty for none (a mix's waveform is its own row). */
		heading?: string;
		/** How many comments the song has; with `onopen`, the label is a button that opens the page's Comments panel. */
		count?: number;
		onopen?: () => void;
		/** Zoomed in (docs/stem-engine.md "Zoom"): the seconds the stem player's lanes show; null is the whole song. */
		view?: { start: number; end: number } | null;
	}

	let {
		engine,
		comments,
		card,
		canComment = false,
		dimWaveform = true,
		oncontext,
		heading = "Comments",
		showTip = true,
		count = 0,
		onopen,
		view = null,
	}: Props = $props();
	const HOW_TO =
		"⌘-click (Ctrl-click) or right-click this row or a waveform to leave a comment at that spot.";
	let open = $state<string | null>(null);
	let duration = $derived(Math.max(engine.duration, ...comments.map((c) => c.at), 1));
	let peaks = $derived(
		engine.mixPeaks.length > 0
			? engine.mixPeaks
			: combinePeaks(
					engine.stems.map((s) => ({ peaks: s.peaks, duration: s.duration })),
					engine.duration,
				),
	);
	let marked = $derived(comments.find((c) => c.id === open));
	/** The view as fractions of the row's song, as the waveform takes it. */
	let viewFractions = $derived(
		view ? { from: view.start / duration, to: view.end / duration } : null,
	);
	/** The mix's detail peaks with the bins in the player's whole length, read only when zoomed: the read is what fetches a streamed song's files. */
	let wave = $derived.by(() => {
		const held = view ? mixWaveOf(engine) : null;
		return held ? { pairs: held.pairs, length: engine.duration * held.perSecond } : null;
	});
	/** A second as a percentage of the row's width: of the song, or of the seconds in view. */
	const pos = (t: number) =>
		view ? ((t - view.start) / (view.end - view.start)) * 100 : (t / duration) * 100;
	/** Zoomed, only the comments in view are drawn (the row does not clip: a card hangs below it). */
	let shown = $derived(
		view ? comments.filter((c) => c.at >= view.start && c.at <= view.end) : comments,
	);

	function onwindowpointerdown(e: PointerEvent) {
		if (open && !(e.target as HTMLElement).closest("[data-comment-anchor]")) open = null;
	}
	function onwindowkeydown(e: KeyboardEvent) {
		if (e.key === "Escape") open = null;
	}
</script>

<svelte:window onpointerdown={onwindowpointerdown} onkeydown={onwindowkeydown} />

<!-- On the stem rows' grid (StemRow.svelte): one column, the heading over the waveform, until the
     player's container reaches @4xl, then the 14rem toolbar column beside it, so the mix waveform
     starts and ends where the stems' do. -->
<div
	class="grid items-center gap-x-3 gap-y-2 py-2 leading-none
	{heading ? 'grid-cols-1 @4xl-grid-cols-[14rem_minmax(0,1fr)]' : 'grid-cols-2 sm-grid-cols-1'}"
	role="group"
	aria-label="Comments on the timeline"
>
	{#if heading}
		<div class="text-11px opacity-90" title={canComment ? HOW_TO : undefined}>
			{#if onopen}
				<!-- The page's Comments panel: the list, and Add a comment. -->
				<button
					type="button"
					class="link-dim flex items-center gap-1"
					title="Open the comments"
					aria-label="Comments{count ? ` (${count})` : ''}"
					onclick={onopen}
				>
					<span class="i-ph-hands-clapping-bold" aria-hidden="true"></span>{heading}{#if count}
						({count})
					{/if}
				</button>
			{:else}
				{heading}
			{/if}
		</div>
	{/if}

	<div class="relative min-w-0" title={canComment ? HOW_TO : undefined}>
		<div class={dimWaveform ? "opacity-50" : ""}>
			<Waveform
				{peaks}
				progress={engine.duration > 0 ? engine.position / engine.duration : 0}
				span={engine.duration > 0 ? engine.duration / duration : 1}
				label="Mix"
				onseek={(f, by) => engine.seek(f * duration, { deselect: by === "click" })}
				oncontext={oncontext ? (f, x, y) => oncontext(f * duration, x, y) : undefined}
				range={
					engine.loop && duration > 0
						? { from: engine.loop.start / duration, to: engine.loop.end / duration }
						: null
				}
				onrange={
					engine.setLoop
						? (from, to) => engine.setLoop?.({ start: from * duration, end: to * duration })
						: undefined
				}
				onrangeend={() => engine.goToSelection?.()}
				view={viewFractions}
				{wave}
			/>
		</div>
		{#if canComment && comments.length === 0 && showTip}
			<p class="pointer-events-none absolute inset-0 grid place-items-center px-3">
				<span class="rounded bg-oxford/85 px-2 py-1 text-center text-12px opacity-90">
					{HOW_TO}
				</span>
			</p>
		{/if}
		{#if marked && shown.includes(marked)}
			<div
				class="pointer-events-none absolute inset-y-0 w-px bg-accent"
				style:left="{pos(marked.at)}%"
			></div>
		{/if}
		{#each shown as c (c.id)}
			{@const left = pos(c.at)}
			<div class="absolute top-0 h-7" style:left="{left}%" data-comment-anchor>
				<button
					type="button"
					class="-ml-2 grid h-7 w-4 place-items-center text-14px transition-colors {open === c.id
						? 'text-accent'
						: 'opacity-80 hover-text-accent hover-opacity-100'}"
					title={c.title}
					aria-label="Comment: {c.title}"
					aria-expanded={open === c.id}
					onclick={() => (open = open === c.id ? null : c.id)}
				>
					<span class="i-ph-hands-clapping-fill"></span>
				</button>
				{#if open === c.id}
					<div
						class="absolute top-8 z-30 w-72 rounded-md border border-white/15 bg-oxford-800 p-3 text-sm shadow-lg shadow-black/50 {left >
						60
							? 'right-0'
							: 'left-0'}"
						role="dialog"
						aria-label={c.title}
					>
						{@render card(c.id)}
					</div>
				{/if}
			</div>
		{/each}
	</div>
</div>
