<script lang="ts">
	import type { SpelledNote } from "#lib/utils/noteSpelling.js";

	/**
	 * The notes sounding, on a small treble staff (docs/piano.md, "The
	 * staff"): five lines with the bottom line E4, a step (a line or a
	 * space) half a line apart, ledger lines where a note sits off the staff,
	 * accidentals before the heads, the same drawing as the chord player's
	 * readout. The view is C3 to C6, the three octaves a treble staff reads
	 * with ledger lines, whatever keyboard feeds it, so the picture is one
	 * height: a note above it is drawn octaves down under `8va` (`15ma` for
	 * two), a note below it octaves up over `8vb`, as an engraver writes
	 * what is far off the staff. Before, the view ran from G2 to B6, most of
	 * it empty, and a note past either end sat at the edge, as another
	 * note. `activeMidi` lights the note an arpeggiator is on.
	 *
	 * The picture is `SCALE` times the drawing's own units: the lines 8.4 px
	 * apart and a head 13 px wide, where they were 4.8 and 7.5 and hard to
	 * read (a request of 2026-10-23, "make the staff larger").
	 */
	interface Props {
		notes: SpelledNote[];
		activeMidi?: number | null;
		/** The notes are a guide, a chord to play, not what is sounding: drawn in the guide's color (the piano's chord finder). */
		guide?: boolean;
		class?: string;
	}
	let { notes, activeMidi = null, guide = false, class: svgClass = "" }: Props = $props();
	/** The heads' and accidentals' color. */
	const ink = $derived(guide ? "fill-sky-300" : "fill-accent");

	/** Half a line per step. */
	const STEP = 2.4;
	/** The view's lowest and highest step: a step past C3 (nine under the bottom line) and C6 (twelve over it). */
	const LOW = -10;
	const HIGH = 13;
	const PAD = 5;
	const W = 112;
	/** The picture's size over the drawing's units. */
	const SCALE = 1.75;
	const H = (HIGH - LOW) * STEP + PAD * 2;
	const y = (step: number) => PAD + (HIGH - step) * STEP;
	/** Where a note is drawn: its own step, or whole octaves nearer when it is outside the view, and how many (up is positive: it sounds that much higher than drawn). */
	const place = (step: number): { step: number; octaves: number } => {
		let at = step;
		let octaves = 0;
		for (; at > HIGH - 1; at -= 7) octaves++;
		for (; at < LOW + 1; at += 7) octaves--;
		return { step: at, octaves };
	};
	/** The mark over (or under) a note drawn octaves from where it sounds. */
	const ottava = (octaves: number): string =>
		octaves === 0
			? ""
			: `${Math.abs(octaves) === 1 ? "8v" : Math.abs(octaves) === 2 ? "15m" : "22m"}${octaves > 0 ? "a" : "b"}`;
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
	/** Each note as it is drawn: where its head goes, its octave mark and where that goes (over a note that sounds higher, under one that sounds lower), and whether it is lit. */
	const placed = $derived(
		notes.map((n, i) => {
			const at = place(n.step);
			const cy = y(at.step);
			return {
				...n,
				step: at.step,
				x: (x0 + i * dx).toFixed(1),
				cy: cy.toFixed(1),
				mark: ottava(at.octaves),
				markY: (cy + (at.octaves > 0 ? -4 : 7)).toFixed(1),
				lit: i === activeIndex,
			};
		}),
	);
	const label = $derived(
		notes.length ? `On the staff: ${notes.map((n) => n.name).join(" ")}` : "An empty staff",
	);
</script>

<svg
	class={svgClass}
	viewBox="0 0 {W} {H}"
	width={W * SCALE}
	height={H * SCALE}
	role="img"
	aria-label={label}
>
	<g class="stroke-current opacity-70" stroke-width="0.6">
		{#each [0, 2, 4, 6, 8] as step (step)}
			<line x1={CLEF_LEFT} x2={right} y1={y(step)} y2={y(step)} />
		{/each}
		{#each placed as n (n.midi)}
			{#each ledgers(n.step) as s (s)}
				<line x1={+n.x - 4.5} x2={+n.x + 4.5} y1={y(s)} y2={y(s)} />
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
		font-family="serif"
	>
		𝄞
	</text>
	{#each placed as n (n.midi)}
		{#if n.lit}
			<circle class="fill-accent/35" cx={n.x} cy={n.cy} r="5" />
		{/if}
		<ellipse
			class={n.lit ? "fill-white" : ink}
			cx={n.x}
			cy={n.cy}
			rx="3.2"
			ry="2.2"
			transform="rotate(-20 {n.x} {n.cy})"
		/>
		{#if n.mark}
			<!-- Drawn octaves from where it sounds: 8va over a note that sounds higher, 8vb under one that sounds lower. -->
			<text
				class="fill-current opacity-80"
				font-size="4.4"
				font-style="italic"
				text-anchor="middle"
				x={n.x}
				y={n.markY}
				data-ottava
			>
				{n.mark}
			</text>
		{/if}
		{#if n.accidental}
			<text
				class={ink}
				font-size="7"
				text-anchor="end"
				dominant-baseline="central"
				x={(+n.x - 4).toFixed(1)}
				y={n.cy}
			>
				{n.accidental}
			</text>
		{/if}
	{/each}
</svg>
