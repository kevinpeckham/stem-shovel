<script lang="ts">
	import { amp } from "#lib/audio/amp.svelte.js";
	import FloatingPanel from "#lib/components/FloatingPanel.svelte";
	import Tuner from "#lib/components/TunerMachine.svelte";
	import { revealDocked } from "#lib/utils/revealDocked.js";

	/**
	 * The tuner in a panel of its own beside a practice amp (the song page,
	 * Dawn): floating from lg, docked in the page below, where it is scrolled
	 * into view as it opens. The tuner is mounted
	 * only while the panel is open, and starts as it mounts: opening the panel
	 * is the press, and closing it lets the input go. On Automatic it listens
	 * to the amp's input while the amp is on, and to the microphone otherwise
	 * (src/lib/machines/tuner/machine.ts, "followHost").
	 */
	interface Props {
		open: boolean;
		/** Where the panel's place and size are remembered, per page. */
		storageKey: string;
		/** The panel's own close button. */
		onclose: () => void;
	}
	let { open, storageKey, onclose }: Props = $props();
</script>

<!-- At the left, and narrow: the amp's panel opens at the right, and on a wide window neither covers the other. -->
<FloatingPanel
	{open}
	title="Tuner"
	{storageKey}
	width={520}
	height={460}
	startAt="left"
	onminimise={onclose}
>
	<div class="p-3" {@attach revealDocked}>
		<Tuner autostart source={() => (amp.on ? amp.inputTap() : null)} />
	</div>
</FloatingPanel>
