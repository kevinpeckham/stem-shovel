import { describe, expect, it } from "vite-plus/test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { staticMachineImports } from "./staticMachineImports";

describe("staticMachineImports", () => {
	it("finds a static import of a machine, its parts or the Effect UI half of the bridge", () => {
		const source = [
			'\timport { startTuner } from "#lib/machines/tuner/machine.js";',
			'\timport { makeInputs } from "#lib/machines/tuner/input.js";',
			'\timport { defineMachine } from "#lib/machines/defineMachine.js";',
			'\timport "#lib/machines/tuner/machine.js";',
			'\texport { startTuner } from "../machines/tuner/machine";',
		].join("\n");
		expect(staticMachineImports(source)).toEqual([
			"#lib/machines/tuner/machine.js",
			"#lib/machines/tuner/input.js",
			"#lib/machines/defineMachine.js",
			"#lib/machines/tuner/machine.js",
			"../machines/tuner/machine",
		]);
	});

	it("counts `import { type X }`, which keeps the module as a side-effect import", () => {
		expect(
			staticMachineImports('import {\n\ttype Snapshot,\n} from "#lib/machines/tuner/machine.js";'),
		).toEqual(["#lib/machines/tuner/machine.js"]);
	});

	it("allows the bridge's Svelte half, a first drawing, type imports and the dynamic import", () => {
		const source = [
			'import { createMachine } from "#lib/machines/createMachine.svelte.js";',
			'import { offSnapshot } from "#lib/machines/tuner/snapshot.js";',
			'import type { HostEvent } from "#lib/machines/tuner/machine.js";',
			'const load = () => import("#lib/machines/tuner/machine.js");',
			'import { DRUM_VOICE_IDS } from "#lib/constants/drumMachine.js";',
		].join("\n");
		expect(staticMachineImports(source)).toEqual([]);
	});
});

/** Every module outside the machines' own folder, tests excepted. */
function hostFiles(dir: string, out: string[] = []): string[] {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) {
			if (path !== join("src", "lib", "machines")) hostFiles(path, out);
		} else if (/\.(svelte|ts)$/.test(entry.name) && !entry.name.endsWith(".test.ts"))
			out.push(path);
	}
	return out;
}

describe("the machines (docs/foldkit-machines-design-2026-12-02.md)", () => {
	it("are never imported statically by a component, a route or any other module: the bridge loads them", () => {
		const found = hostFiles("src").flatMap((file) =>
			staticMachineImports(readFileSync(file, "utf8")).map((specifier) => `${file}: ${specifier}`),
		);
		expect(found).toEqual([]);
	});

	it("are drawn by components that keep no $state of their own about the tool", () => {
		const backed = hostFiles("src").filter(
			(file) => file.endsWith(".svelte") && readFileSync(file, "utf8").includes("createMachine("),
		);
		expect(backed).toContain(join("src", "lib", "components", "TunerMachine.svelte"));
		const withState = backed.filter((file) => /\$state\b/.test(readFileSync(file, "utf8")));
		expect(withState).toEqual([]);
	});
});
