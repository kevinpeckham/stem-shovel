<script lang="ts">
	import { type SpelledNote, spellNote } from "#lib/utils/noteSpelling.js";

	/**
	 * The notes sounding, on a small treble staff (docs/piano.md, "The
	 * staff"): five lines with the bottom line E4, a step (a line or a
	 * space) half a line apart, ledger lines where a note sits off the staff,
	 * accidentals before the heads, the same drawing as the chord player's
	 * readout. The view runs from G2 to B6, or with `low` and `high` (a
	 * keyboard's lowest and highest key) just far enough to hold those and
	 * the staff with a ledger line each side: the piano's screen keeps no
	 * room for notes its keys cannot play, which was most of its height. A
	 * note past either end sits at the edge. `activeMidi` lights the note an
	 * arpeggiator is on.
	 *
	 * The picture is `SCALE` times the drawing's own units: the lines 8.4 px
	 * apart and a head 13 px wide, where they were 4.8 and 7.5 and hard to
	 * read (a request of 2026-10-23, "make the staff larger").
	 */
	interface Props {
		notes: SpelledNote[];
		activeMidi?: number | null;
		/** The lowest and highest notes to keep room for, as MIDI numbers; G2 to B6 without them. */
		low?: number;
		high?: number;
		class?: string;
	}
	let { notes, activeMidi = null, low, high, class: svgClass = "" }: Props = $props();

	/** Half a line per step. */
	const STEP = 2.4;
	/** The view's lowest and highest step: a step past the range's ends, and never short of the first ledger line under or over the staff. */
	const LOW = $derived(low === undefined ? -12 : Math.min(-2, spellNote(low, false).step) - 1);
	const HIGH = $derived(high === undefined ? 18 : Math.max(10, spellNote(high, false).step) + 1);
	const PAD = 5;
	const W = 112;
	/** The picture's size over the drawing's units. */
	const SCALE = 1.75;
	const H = $derived((HIGH - LOW) * STEP + PAD * 2);
	const y = (step: number) => PAD + (HIGH - Math.max(LOW, Math.min(HIGH, step))) * STEP;
	const ledgers = (step: number): number[] => {
		const out: number[] = [];
		for (let s = -2; s >= step; s -= 2) out.push(s);
		for (let s = 10; s <= step; s += 2) out.push(s);
		return out;
	};
	const activeIndex = $derived.by(() => {
		if (activeMidi === null) return -1;
		const exact = notes.findIndex((n) => n.midi === activeMidi);
		if (exact >= 0) return exact;
		return notes.findIndex((n) => n.midi % 12 === activeMidi % 12);
	});
	/** Where the notes' room starts; the lines start at `CLEF_LEFT`, under the clef, as on a printed staff. */
	const left = 18;
	const CLEF_LEFT = 2;
	const right = W - 6;
	const dx = $derived(Math.min(11, (right - left - 10) / Math.max(1, notes.length)));
	const x0 = $derived(left + 8 + (right - left - 10 - dx * (notes.length - 1)) / 2);
</script>

<svg
	class={svgClass}
	viewBox="0 0 {W} {H}"
	width={W * SCALE}
	height={H * SCALE}
	role="img"
	aria-label={notes.length
		? `On the staff: ${notes.map((n) => n.name).join(" ")}`
		: "An empty staff"}
>
	<g class="stroke-current opacity-70" stroke-width="0.6">
		{#each [0, 2, 4, 6, 8] as step (step)}
			<line x1={CLEF_LEFT} x2={right} y1={y(step)} y2={y(step)} />
		{/each}
		{#each notes as n, i (n.midi)}
			{@const x = x0 + i * dx}
			{#each ledgers(n.step) as s (s)}
				<line x1={x - 4.5} x2={x + 4.5} y1={y(s)} y2={y(s)} />
			{/each}
		{/each}
	</g>
	<!-- The clef, about the staff's own height and centered on its middle line (it was a 7 px mark beside it). -->
	<text
		class="fill-current opacity-60"
		font-size="17"
		text-anchor="middle"
		dominant-baseline="central"
		x={CLEF_LEFT + 8}
		y={y(4)}
		font-family="serif">𝄞</text
	>
	{#each notes as n, i (n.midi)}
		{@const x = x0 + i * dx}
		{#if i === activeIndex}
			<circle class="fill-accent/35" cx={x.toFixed(1)} cy={y(n.step).toFixed(1)} r="5" />
		{/if}
		<ellipse
			class={i === activeIndex ? "fill-white" : "fill-accent"}
			cx={x.toFixed(1)}
			cy={y(n.step).toFixed(1)}
			rx="3.2"
			ry="2.2"
			transform="rotate(-20 {x.toFixed(1)} {y(n.step).toFixed(1)})"
		/>
		{#if n.accidental}
			<text
				class="fill-accent"
				font-size="7"
				text-anchor="end"
				dominant-baseline="central"
				x={(x - 4).toFixed(1)}
				y={y(n.step).toFixed(1)}>{n.accidental}</text
			>
		{/if}
	{/each}
</svg>
