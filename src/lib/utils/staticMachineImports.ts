/**
 * The static imports in `source` that would put a machine's Foldkit code
 * (and so Effect and Foldkit) into the importing module's chunk: anything
 * under `machines/` except the bridge's Svelte half
 * (`createMachine.svelte`) and a machine's first drawing (`<tool>/snapshot`).
 * A machine is loaded through the bridge's `load`, a dynamic `import()`,
 * which this does not count; nor an `import type`, which leaves nothing
 * behind. `import { type X }` does count: with `verbatimModuleSyntax` it
 * keeps the module as a side-effect import.
 */
const IMPORT = /^\s*(?:import|export)\s+(type\s+)?(?:[^"';]*?\s+from\s+)?["']([^"']+)["']/gm;
const MACHINES = /(?:^|\/)machines\//;
const BRIDGE_OR_DRAWING = /machines\/(?:createMachine\.svelte|[^/]+\/snapshot)(?:\.js|\.ts)?$/;

export function staticMachineImports(source: string): string[] {
	const found: string[] = [];
	for (const [, typeOnly, specifier] of source.matchAll(IMPORT)) {
		if (typeOnly || !MACHINES.test(specifier)) continue;
		if (!BRIDGE_OR_DRAWING.test(specifier)) found.push(specifier);
	}
	return found;
}
