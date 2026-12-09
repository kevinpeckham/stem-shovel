<script lang="ts">
	/**
	 * A take's star (docs/demo-recording.md, "Favorite takes"): the idea's
	 * maker marks the takes worth coming back to. A toggle button, pressed
	 * and filled on a favorite; the page saves the change (`setTakeFavorite`)
	 * and holds the button while it does.
	 */
	interface Props {
		favorite: boolean;
		/** The take as the list names it ("Take 2 · Chorus"), for the button's name. */
		label: string;
		onchange: (favorite: boolean) => void;
		disabled?: boolean;
		class?: string;
	}
	let { favorite, label, onchange, disabled = false, class: extra = "" }: Props = $props();
</script>

<button
	type="button"
	class="grid h-8 w-8 place-items-center rounded transition-colors hover-bg-slate-800/10 disabled:opacity-50 media-touch:h-10 media-touch:w-10 {favorite
		? 'text-amber-600'
		: 'text-oxford/45 hover-text-oxford/80'} {extra}"
	aria-pressed={favorite}
	aria-label="Favorite: {label}"
	title={favorite ? "A favorite: click to take the star off" : "Mark as a favorite"}
	{disabled}
	onclick={() => onchange(!favorite)}
>
	<span class="{favorite ? 'i-ph-star-fill' : 'i-ph-star'} text-18px" aria-hidden="true"></span>
</button>
