<script lang="ts">
	import { HEX_COLOR } from "#lib/constants/stemTints.js";

	/**
	 * The last swatch of a tint row: any color, from the browser's color
	 * picker (a stem's row menu, a Dawn track's menu, a bus's strip). With no
	 * color chosen it is a bright color wheel with a plus on it, so it reads
	 * as "pick one" and not as one more tint: drawn in the palette's own
	 * pastels it was missed beside the presets (Kevin, 2026-12-02). Once a
	 * color is chosen the swatch wears it, ringed as a chosen preset is.
	 * `oninput` hears every color of a drag in the picker and `onchange` the
	 * committed one, both as a lower-case `#rrggbb`; the caller gives the
	 * size (`class`, the row's own swatch size).
	 */
	interface Props {
		/** The custom color in force, or null when the owner wears a preset or none. */
		color: string | null;
		oninput?: (hex: string) => void;
		onchange?: (hex: string) => void;
		class?: string;
	}
	let { color, oninput, onchange, class: size = "h-5 w-5" }: Props = $props();

	const chosen = $derived(color !== null && HEX_COLOR.test(color));
	/** The hues round the wheel at full strength: unlike the presets on purpose. */
	const WHEEL = "conic-gradient(#ff4d4d, #ffd21f, #3ddc6a, #20c4f4, #6a6cff, #f04dff, #ff4d4d)";
</script>

<label
	class="{size} relative grid shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full border {chosen
		? 'border-white ring-1 ring-white/60'
		: 'border-white/60 hover:border-white'}"
	style:background={chosen ? color : WHEEL}
	title={chosen ? `Any color (${color})` : "Any color"}
	data-chosen={chosen}
>
	{#if !chosen}
		<!-- The plus on a dark dot, so it shows on every hue of the wheel. -->
		<span
			class="pointer-events-none grid h-3/5 w-3/5 place-items-center rounded-full bg-oxford-900/85 text-white"
			data-plus
			aria-hidden="true"
		>
			<span class="i-ph-plus-bold block text-9px"></span>
		</span>
	{/if}
	<input
		type="color"
		class="absolute -inset-2 h-[calc(100%+1rem)] w-[calc(100%+1rem)] cursor-pointer opacity-0"
		aria-label="Any color"
		value={chosen && color ? color : "#7fb2c2"}
		oninput={(e) => oninput?.(e.currentTarget.value.toLowerCase())}
		onchange={(e) => onchange?.(e.currentTarget.value.toLowerCase())}
	/>
</label>
