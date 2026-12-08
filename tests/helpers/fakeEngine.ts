import type { StemEngine } from "#lib/audio/engine.svelte.js";
import { vi } from "vite-plus/test";

/**
 * A StemEngine stand-in for component tests: the reactive fields the
 * components read, and spies for what they call. No AudioContext.
 */
export function fakeEngine(overrides: Partial<StemEngine> = {}): StemEngine {
	return {
		status: "ready",
		playing: false,
		position: 0,
		duration: 256.7,
		master: 1,
		stems: [],
		loaded: 0,
		total: 0,
		error: null,
		anySolo: false,
		toggle: vi.fn(),
		play: vi.fn(),
		pause: vi.fn(),
		seek: vi.fn(),
		setMaster: vi.fn(),
		setPan: vi.fn(),
		levels: {},
		masterLevel: { level: 0, hold: 0, heldAt: 0, clipped: false, rms: 0 },
		resetClips: vi.fn(),
		loop: null,
		looping: false,
		setLoop: vi.fn(),
		goToSelection: vi.fn(),
		setLooping: vi.fn(),
		toggleLooping: vi.fn(),
		retint: vi.fn(),
		bufferOf: vi.fn(() => null),
		mix: vi.fn(() => ({ master: 1, stems: [] })),
		...overrides,
	} as unknown as StemEngine;
}
