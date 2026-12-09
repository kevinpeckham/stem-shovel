import { render } from "@testing-library/svelte";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";

/**
 * The tuner's panel beside a practice amp: the real FloatingPanel around a
 * stand-in tuner, which records the props it is given, and a stand-in amp.
 */
const stand = vi.hoisted(() => ({
	tuners: [] as { autostart?: boolean; source?: () => unknown }[],
	amp: { on: false, inputTap: () => "the amp's input" as unknown },
}));
vi.mock("#lib/components/TunerMachine.svelte", () => ({
	default: (_anchor: unknown, props: (typeof stand.tuners)[number]) => {
		stand.tuners.push(props);
	},
}));
vi.mock("#lib/audio/amp.svelte.js", () => ({ amp: stand.amp }));

const { default: TunerPanel } = await import("./TunerPanel.svelte");
const props = { storageKey: "stemshovel.test.tuner-panel", onclose: () => {} };

const reveal = vi.fn();

describe("TunerPanel", () => {
	beforeAll(() => {
		// jsdom has no scrollIntoView (the docked panel brings its tuner into view).
		Object.defineProperty(Element.prototype, "scrollIntoView", {
			value: reveal,
			configurable: true,
		});
	});
	beforeEach(() => {
		reveal.mockClear();
		stand.tuners = [];
		stand.amp.on = false;
	});

	test("closed, no tuner is mounted, so none listens", () => {
		render(TunerPanel, { ...props, open: false });
		expect(stand.tuners).toHaveLength(0);
	});

	test("opened, it mounts a tuner that starts at once", () => {
		render(TunerPanel, { ...props, open: true });
		expect(stand.tuners).toHaveLength(1);
		expect(stand.tuners[0].autostart).toBe(true);
		// jsdom lays nothing out, so the panel counts as docked: its tuner is brought into view.
		expect(reveal).toHaveBeenCalledTimes(1);
	});

	test("its tuner is offered the amp's input while the amp is on, and nothing while it is off", () => {
		render(TunerPanel, { ...props, open: true });
		const source = stand.tuners[0].source!;
		expect(source()).toBeNull();
		stand.amp.on = true;
		expect(source()).toBe("the amp's input");
		stand.amp.on = false;
		expect(source()).toBeNull();
	});
});
