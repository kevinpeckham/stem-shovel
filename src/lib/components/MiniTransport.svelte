<script lang="ts">
	import type { StemEngine } from "#lib/audio/engine.svelte.js";
	import { type BarGrid, formatPosition } from "#lib/audio/measures.js";
	import { readoutMode } from "#lib/audio/readout.svelte.js";

	/**
	 * The stem player's transport in one line, fixed to the top of a phone's
	 * screen: Go to beginning, Play, Loop and the position. The song page
	 * shows it once the full transport has scrolled away and while the stem
	 * rows are on screen (StemPlayer, `floatTransport`), where a wider window
	 * keeps the full transport itself in place: that one is 176 px tall on a
	 * phone, too much of the screen to hold. Everything else (the tempo, key
	 * and time signature, the click, the master) stays on the full one. It
	 * has no keys of its own: Transport.svelte answers Space, Home and L.
	 */
	interface Props {
		engine: StemEngine;
		/** When the song has a tempo and a meter, the position can read in bars (the transport's own choice of format). */
		grid?: BarGrid | null;
		fps?: number;
	}
	let { engine, grid = null, fps = 25 }: Props = $props();

	const waiting = $derived(engine.status !== "ready");
	const now = $derived(formatPosition(readoutMode(!!grid), engine.position, { fps, grid }));
	const quiet =
		"grid h-10 w-10 shrink-0 place-items-center rounded-lg border transition-all active:scale-95 disabled:opacity-40";
</script>

<div
	class="fixed left-2 right-2 top-[max(0.5rem,env(safe-area-inset-top))] z-20 flex items-center gap-2 rounded-md border border-current/40 bg-oxford-800 px-3 py-2 shadow-lg shadow-black/40 md:hidden"
	role="group"
	aria-label="Transport"
	data-mini-transport
>
	<button
		type="button"
		class="{quiet} border-white/15 bg-white/5 text-neutral-100"
		aria-label="Go to beginning"
		disabled={waiting}
		onclick={() => engine.seek(0)}
	>
		<span class="i-ph-skip-back-fill text-20px" aria-hidden="true"></span>
	</button>
	<button
		type="button"
		class="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-accent text-oxford transition-all active:scale-95 disabled:opacity-40"
		aria-label={engine.playing ? "Pause" : "Play"}
		disabled={waiting}
		onclick={() => engine.toggle()}
	>
		<span
			class="{engine.playing ? 'i-ph-pause-fill' : 'i-ph-play-fill'} text-24px"
			aria-hidden="true"
		></span>
	</button>
	<button
		type="button"
		class="{quiet} {engine.looping
			? 'border-accent bg-accent/20 text-accent'
			: 'border-white/15 bg-white/5 text-neutral-100'}"
		aria-label="Loop"
		aria-pressed={engine.looping}
		disabled={waiting}
		onclick={() => engine.toggleLooping()}
	>
		<span class="i-ph-repeat text-20px" aria-hidden="true"></span>
	</button>
	<span
		class="ml-auto min-w-0 truncate rounded-md bg-black/40 px-3 py-2 text-22px leading-none tabular-nums"
	>
		{now}
	</span>
</div>
