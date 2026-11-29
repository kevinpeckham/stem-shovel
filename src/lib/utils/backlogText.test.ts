import { describe, expect, test } from "vite-plus/test";
import { backlogText } from "./backlogText";

describe("backlogText", () => {
	test("plain words pass as they are", () => {
		expect(backlogText("Mandolin tunings in the tuner, please.", 200)).toBe(
			"Mandolin tunings in the tuner, please.",
		);
	});
	test("one line: line breaks, tabs and runs of spaces become one space", () => {
		expect(backlogText("  one\r\ntwo\n\n\tthree   four ", 200)).toBe("one two three four");
	});
	test("control and invisible formatting characters are removed", () => {
		expect(backlogText("a\u0000b\u0007c\u001bd\u007fe​f‮g﻿h", 200)).toBe("abcdefgh");
	});
	test("Markdown and HTML special characters are escaped", () => {
		expect(backlogText("**bold** _em_ `code` [link](x) <b>&amp; # | ~ !", 200)).toBe(
			"\\*\\*bold\\*\\* \\_em\\_ \\`code\\` \\[link\\]\\(x\\) \\<b\\>\\&amp; \\# \\| \\~ \\!",
		);
		expect(backlogText("a\\b", 200)).toBe("a\\\\b");
	});
	test("no raw links: a scheme, a www. host and an email address are defanged", () => {
		expect(backlogText("see https://evil.example/x and www.evil.example", 200)).toBe(
			"see https\\[:\\]//evil.example/x and www\\[.\\]evil.example",
		);
		expect(backlogText("javascript:alert(1) or mailto:x", 200)).toBe(
			"javascript\\[:\\]alert\\(1\\) or mailto\\[:\\]x",
		);
		expect(backlogText("write me@example.com", 200)).toBe("write me\\[at\\]example.com");
	});
	test("cut to the length before escaping, with an ellipsis", () => {
		expect(backlogText("abcdef", 4)).toBe("abc…");
		expect(backlogText("**cd", 3)).toBe("\\*\\*…");
		expect(backlogText("abcd", 4)).toBe("abcd");
	});
});
