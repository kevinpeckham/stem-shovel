/**
 * The bar numbers a chart's HTML was drawn with, read from its element's own
 * opening tag: `played` when `<barmark-chart>` or `<barmark-score>` carries
 * `bar-numbers="played"` (the renderer writes its options as attributes),
 * null for written numbers, numbers off, or HTML that is no chart element.
 * `ChartHtml` compares it with the mode asked for, so a chart the server
 * already drew that way is left alone.
 */
export function drawnBarNumbers(html: string): "played" | null {
	const tag = /^\s*<barmark-(?:chart|score)\b[^>]*>/.exec(html)?.[0] ?? "";
	return /\sbar-numbers="played"/.test(tag) ? "played" : null;
}
