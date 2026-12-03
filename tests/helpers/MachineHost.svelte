<script lang="ts">
	import {
		type Machine,
		type MachineOptions,
		createMachine,
	} from "#lib/machines/createMachine.svelte.js";

	/**
	 * The smallest component that runs a machine, for the bridge's own tests
	 * (src/lib/machines/createMachine.svelte.test.ts): it hands the machine
	 * back to the test, which drives it and reads it directly.
	 */
	interface Props {
		options: MachineOptions<{ count: number }, { _tag: string }, { startAt: number }, undefined>;
		onmachine: (machine: Machine<{ count: number }, { _tag: string }>) => void;
	}
	let { options, onmachine }: Props = $props();

	// Once, at setup, as a component calls it.
	// svelte-ignore state_referenced_locally
	onmachine(createMachine(options));
</script>
