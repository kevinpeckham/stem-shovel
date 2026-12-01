<script lang="ts">
	import type { TimeView } from "#lib/audio/timeView.svelte.js";

	/**
	 * The stem player's zoom (docs/stem-engine.md "Zoom"): out, in and back
	 * to the whole song, beside the Tracks / Stage switch. A step is Dawn's
	 * (×1.5) and keeps the playhead where it is when it is in view. Under a
	 * finger (`media-touch:`) the buttons are 44 by 36 pixels, not the 26 by 19
	 * a mouse gets.
	 */
	interface Props {
		time: TimeView;
		/** The playhead, seconds: what a step keeps still. */
		position: number;
	}

	let { time, position }: Props = $props();
	const button =
		"border border-current/40 px-1.5 py-0.5 opacity-80 hover-opacity-100 disabled-opacity-30 disabled-cursor-default media-touch:grid media-touch:h-9 media-touch:w-11 media-touch:place-items-center media-touch:p-0";
</script>

<span class="inline-flex text-11px" role="group" aria-label="Zoom the stems' timeline">
	<button
		class="{button} rounded-l"
		type="button"
		aria-label="Zoom out"
		title="Zoom out (⌘-wheel over the waveforms)"
		disabled={!time.canZoomOut}
		onclick={() => time.zoom(-1, time.anchorAt(position))}
	>
		<span
			class="i-ph-magnifying-glass-minus block text-13px media-touch:text-16px"
			aria-hidden="true"
		></span>
	</button>
	<button
		class="{button} border-l-0"
		type="button"
		aria-label="Zoom in"
		title="Zoom in (⌘-wheel over the waveforms)"
		disabled={!time.canZoomIn}
		onclick={() => time.zoom(1, time.anchorAt(position))}
	>
		<span
			class="i-ph-magnifying-glass-plus block text-13px media-touch:text-16px"
			aria-hidden="true"
		></span>
	</button>
	<button
		class="{button} rounded-r border-l-0"
		type="button"
		aria-label="Fit the whole song"
		title="Fit the whole song"
		disabled={!time.canZoomOut}
		onclick={() => time.fitSong()}
	>
		<span
			class="i-ph-arrows-out-line-horizontal block text-13px media-touch:text-16px"
			aria-hidden="true"
		></span>
	</button>
</span>
