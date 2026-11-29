import { describe, expect, test } from "vite-plus/test";
import { insertBacklogLines } from "./insertBacklogLines";

const a = { id: "featAAAA001", line: "- **A** (request `featAAAA001`, …): a" };
const b = { id: "featBBBB001", line: "- **B** (request `featBBBB001`, …): b" };

describe("insertBacklogLines", () => {
	test("no heading yet: it is added at the end with the lines", () => {
		expect(insertBacklogLines("# Backlog\n\n- one\n", [a])).toEqual({
			markdown: `# Backlog\n\n- one\n\n## From feature requests\n\n${a.line}\n`,
			added: ["featAAAA001"],
		});
	});
	test("a file without a final newline gets one first", () => {
		expect(insertBacklogLines("# Backlog", [a]).markdown).toBe(
			`# Backlog\n\n## From feature requests\n\n${a.line}\n`,
		);
	});
	test("an existing section: the lines go at its end, before the next heading", () => {
		const md = `# Backlog\n\n## From feature requests\n\n${a.line}\n\n## Later\n\n- x\n`;
		expect(insertBacklogLines(md, [b]).markdown).toBe(
			`# Backlog\n\n## From feature requests\n\n${a.line}\n${b.line}\n\n## Later\n\n- x\n`,
		);
	});
	test("an existing section at the end of the file", () => {
		const md = `# Backlog\n\n## From feature requests\n\n${a.line}\n`;
		expect(insertBacklogLines(md, [b]).markdown).toBe(`${md}${b.line}\n`);
	});
	test("an empty section gets a blank line after the heading", () => {
		const md = "# Backlog\n\n## From feature requests\n";
		expect(insertBacklogLines(md, [a]).markdown).toBe(`${md}\n${a.line}\n`);
	});
	test("a request already in the file, anywhere, is not added twice", () => {
		const md = `# Backlog\n\n- moved up: request \`featAAAA001\`\n`;
		expect(insertBacklogLines(md, [a, b])).toEqual({
			markdown: `${md}\n## From feature requests\n\n${b.line}\n`,
			added: ["featBBBB001"],
		});
		expect(insertBacklogLines(md, [a])).toEqual({ markdown: md, added: [] });
	});
	test("a heading of the same words at another level is not the section", () => {
		const md = "# Backlog\n\n### From feature requests\n";
		expect(insertBacklogLines(md, [a]).markdown).toBe(
			`${md}\n## From feature requests\n\n${a.line}\n`,
		);
	});
});
