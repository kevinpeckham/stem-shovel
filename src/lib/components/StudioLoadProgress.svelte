<script lang="ts">
	/**
	 * Dawn's loading state on the device's screen (docs/multitrack-recorder.md,
	 * "Loading, said on the page"; a user's report, 2026-10-30, that the only
	 * sign was a faint count on the status line and a button's label in a
	 * side panel). Two phases. While a song's stems are brought in as a new
	 * Dawn song (`importing`, the song's title) nothing can be counted yet:
	 * a bar that moves, and whose stems. Then the audio comes in a few
	 * sources at a time: how many are ready out of the total (`remaining`
	 * and `total`, the engine's `decoding` and `decodingTotal`), as a bar
	 * that fills. Play pressed meanwhile waits and starts by itself
	 * (`waiting`): said here, since the button alone would look dead.
	 */
	let {
		remaining,
		total,
		waiting = false,
		importing = null,
	}: { remaining: number; total: number; waiting?: boolean; importing?: string | null } = $props();

	/** Never fewer than are still to come, so the bar cannot run past full on a count from an older load. */
	const outOf = $derived(Math.max(total, remaining));
	const ready = $derived(outOf - remaining);
</script>

{#if importing !== null}
	<div class="mt-2 max-w-md text-12px" role="status">
		<span class="text-accent">Loading the stems of {importing}…</span>
		<div
			class="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"
			role="progressbar"
			aria-label="Loading the stems"
		>
			<div class="h-full w-1/3 rounded-full bg-accent animate-pulse"></div>
		</div>
	</div>
{:else if remaining > 0}
	<div class="mt-2 max-w-md text-12px">
		<div class="flex items-baseline justify-between gap-3">
			<span class="text-accent">Loading audio</span>
			<span class="tabular-nums opacity-80">{ready} of {outOf} ready</span>
		</div>
		<div
			class="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"
			role="progressbar"
			aria-label="Audio loaded"
			aria-valuemin="0"
			aria-valuemax={outOf}
			aria-valuenow={ready}
		>
			<div
				class="h-full rounded-full bg-accent transition-[width] duration-300"
				style:width="{(100 * ready) / outOf}%"
			></div>
		</div>
		{#if waiting}
			<p class="mt-1 text-accent" role="status">
				Play starts when the rest is in. Press Play again to call it off.
			</p>
		{/if}
	</div>
{/if}
