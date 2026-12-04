<script lang="ts">
	/** The smallest component with a prop, for tests that mount one. */
	let { label }: { label: string } = $props();
</script>

<p data-testid="labelled">{label}</p>
