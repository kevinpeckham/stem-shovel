import { fakeAudioBuffer } from "../../../tests/helpers/fakeAudioBuffer";
import { describe, expect, test } from "vite-plus/test";
import {
	analyse,
	combineFeatures,
	combineKeySegments,
	detectKey,
	detectKeys,
	extractFeatures,
	extractKeySegments,
	fft,
	onsetEnvelope,
} from "./analysis";

const SR = 32_000;

/** Short noise bursts on every beat, louder on the first of each bar. */
function clickTrack(bpm: number, beatsPerBar: number, seconds = 24): AudioBuffer {
	const data = new Float32Array(seconds * SR);
	const beat = (60 / bpm) * SR;
	let seed = 1;
	const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
	for (let n = 0; n * beat < data.length; n++) {
		const start = Math.round(n * beat);
		const gain = n % beatsPerBar === 0 ? 1 : 0.35;
		for (let i = 0; i < 400 && start + i < data.length; i++) {
			data[start + i] += gain * rand() * (1 - i / 400);
		}
	}
	return fakeAudioBuffer([data], SR);
}

/**
 * Noise bursts at fractions of a beat: `hits` is one bar as [beat position, gain]
 * pairs (beats from the downbeat), repeated for `seconds`.
 */
function pattern(
	bpm: number,
	beatsPerBar: number,
	hits: [number, number][],
	seconds = 24,
): AudioBuffer {
	const data = new Float32Array(seconds * SR);
	const beat = (60 / bpm) * SR;
	let seed = 1;
	const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
	for (let bar = 0; bar * beatsPerBar * beat < data.length; bar++) {
		for (const [at, gain] of hits) {
			const start = Math.round((bar * beatsPerBar + at) * beat);
			for (let i = 0; i < 400 && start + i < data.length; i++) {
				data[start + i] += gain * rand() * (1 - i / 400);
			}
		}
	}
	return fakeAudioBuffer([data], SR);
}

/** A sustained chord of sines. */
function chord(midi: number[], seconds = 6): AudioBuffer {
	const data = new Float32Array(seconds * SR);
	for (const m of midi) {
		const f = 440 * 2 ** ((m - 69) / 12);
		for (let i = 0; i < data.length; i++) data[i] += 0.2 * Math.sin((2 * Math.PI * f * i) / SR);
	}
	return fakeAudioBuffer([data], SR);
}

describe("fft", () => {
	test("finds a pure tone in the right bin", () => {
		const n = 1024;
		const re = new Float32Array(n);
		const im = new Float32Array(n);
		for (let i = 0; i < n; i++) re[i] = Math.sin((2 * Math.PI * 64 * i) / n);
		fft(re, im);
		let peak = 0;
		for (let b = 1; b < n / 2; b++)
			if (Math.hypot(re[b], im[b]) > Math.hypot(re[peak], im[peak])) peak = b;
		expect(peak).toBe(64);
	});
});

// The FFT passes take a few seconds each under coverage instrumentation (`bun run test:coverage`).
describe("onsetEnvelope", () => {
	test("a click train peaks at the clicks, at the sample rate over 256 frames a second, with no length cap", () => {
		const seconds = 100;
		const buffer = clickTrack(60, 4, seconds);
		const { onset, fps } = onsetEnvelope(buffer.getChannelData(0), SR);
		expect(fps).toBe(SR / 256);
		expect(onset.length).toBe(Math.floor((seconds * SR - 2048) / 256) + 1);
		// The loudest frame within each second is within two frames of its click (a frame's
		// window ends 2048 samples after it starts, so a click shows in the frames before it).
		for (let s = 1; s < seconds - 1; s++) {
			const from = Math.round((s - 0.5) * fps);
			const to = Math.round((s + 0.5) * fps);
			let peak = from;
			for (let f = from; f < to; f++) if (onset[f]! > onset[peak]!) peak = f;
			expect(Math.abs(peak - (s * fps - 2048 / 256))).toBeLessThanOrEqual(2);
		}
	});

	test("two frames per FFT match a plain FFT per frame, odd frame counts too", () => {
		/** The envelope one frame at a time, as it was before the packing. */
		const reference = (mono: Float32Array) => {
			const [frame, hop] = [2048, 256];
			const frames = Math.floor((mono.length - frame) / hop) + 1;
			const out = new Float32Array(frames);
			let previous = new Float64Array(frame / 2);
			for (let t = 0; t < frames; t++) {
				const re = new Float32Array(frame);
				const im = new Float32Array(frame);
				for (let i = 0; i < frame; i++)
					re[i] = mono[t * hop + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / frame));
				fft(re, im);
				const magnitude = Float64Array.from({ length: frame / 2 }, (_, b) =>
					Math.log1p(10 * Math.hypot(re[b]!, im[b]!)),
				);
				for (let b = 0; b < frame / 2; b++) out[t]! += Math.max(0, magnitude[b]! - previous[b]!);
				previous = magnitude;
			}
			return out;
		};
		let seed = 3;
		const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
		const signal = new Float32Array(10 * SR);
		for (let i = 0; i < signal.length; i++) signal[i] = 0.05 * rand();
		for (let at = 0; at < signal.length; at += SR / 4)
			for (let i = 0; i < 300; i++) signal[at + i]! += rand() * (1 - i / 300);
		// 1243 frames, then 1242 (an even count).
		for (const mono of [signal, signal.subarray(0, signal.length - 256)]) {
			const want = reference(mono);
			const { onset } = onsetEnvelope(mono, SR);
			expect(onset.length).toBe(want.length);
			for (let t = 0; t < want.length; t++)
				expect(Math.abs(onset[t]! - want[t]!)).toBeLessThanOrEqual(1e-4 * Math.abs(want[t]!));
		}
	});

	test("extractFeatures reads its onsets through it, capped at 90 s", () => {
		const buffer = clickTrack(120, 4, 95);
		const features = extractFeatures(buffer);
		const whole = onsetEnvelope(buffer.getChannelData(0), SR);
		expect(features.onset.length).toBe(Math.floor((90 * SR - 2048) / 256) + 1);
		expect(Array.from(features.onset)).toEqual(
			Array.from(whole.onset.subarray(0, features.onset.length)),
		);
	});
});

describe("tempo and meter", { timeout: 30_000 }, () => {
	test("a 120 bpm click track in four", () => {
		const d = analyse(extractFeatures(clickTrack(120, 4)));
		expect(Math.abs(d.tempo.bpm - 120)).toBeLessThan(1.5);
		expect(d.meter.value).toBe("4/4");
	});
	test("a 96 bpm waltz", () => {
		const d = analyse(extractFeatures(clickTrack(96, 3)));
		expect(Math.abs(d.tempo.bpm - 96)).toBeLessThan(1.5);
		expect(d.meter.value).toBe("3/4");
	});
	test("a click track is far less tonal than a chord, and its chroma is weighted down", () => {
		const clicks = extractFeatures(clickTrack(120, 4));
		const keys = extractFeatures(chord([62, 66, 69, 74], 24)); // D major
		expect(clicks.tonal).toBeLessThan(keys.tonal * 0.5);
		const both = combineFeatures([clicks, keys])!;
		expect(detectKey(both.chroma, both.bassChroma).value).toBe("D major");
	});
	test("a three-feel riff over four-beat drums stays 4/4 (fleeing the capitol planet)", () => {
		// Hat and bass in four, a guitar riff in three, and a kick on every beat that says nothing.
		const parts = [
			extractFeatures(clickTrack(120, 4)),
			extractFeatures(clickTrack(120, 4)),
			extractFeatures(clickTrack(120, 3)),
			extractFeatures(clickTrack(120, 1)),
		];
		const d = analyse(combineFeatures(parts)!);
		expect(Math.abs(d.tempo.bpm - 120)).toBeLessThan(1.5);
		expect(d.meter.value).toBe("4/4");
	});
	test("two waltz stems and a flat kick are still a waltz", () => {
		const parts = [
			extractFeatures(clickTrack(96, 3)),
			extractFeatures(clickTrack(96, 3)),
			extractFeatures(clickTrack(96, 1)),
		];
		expect(analyse(combineFeatures(parts)!).meter.value).toBe("3/4");
	});
	test("stems add up: a quiet second stem does not change the answer", () => {
		const a = extractFeatures(clickTrack(140, 4));
		const b = extractFeatures(chord([60, 64, 67], 24));
		const d = analyse(combineFeatures([a, b])!);
		expect(Math.abs(d.tempo.bpm - 140)).toBeLessThan(1.5);
	});
});

describe("subdivision and the tempo ladder", { timeout: 30_000 }, () => {
	const rung = (d: ReturnType<typeof analyse>, factor: number) =>
		d.tempo.alternates.find((r) => r.factor === factor);
	test("straight 4/4 at 120 with eighths: subdivision 2, and 240 and 60 on the ladder", () => {
		// Accented downbeat, beats, softer off-beat eighths.
		const hits: [number, number][] = [0, 1, 2, 3].flatMap((b): [number, number][] => [
			[b, b === 0 ? 1 : 0.7],
			[b + 0.5, 0.5],
		]);
		const d = analyse(extractFeatures(pattern(120, 4, hits)));
		expect(Math.abs(d.tempo.bpm - 120)).toBeLessThan(1.5);
		expect(d.tempo.subdivision).toBe(2);
		expect(d.meter.value).toBe("4/4");
		expect(Math.abs(rung(d, 2)!.bpm - 240)).toBeLessThan(3);
		expect(Math.abs(rung(d, 0.5)!.bpm - 60)).toBeLessThan(1);
		expect(rung(d, 2)!.strength).toBeGreaterThan(0.5);
		expect(rung(d, 0.5)!.strength).toBeGreaterThan(0.5);
		const strengths = d.tempo.alternates.map((r) => r.strength);
		expect(strengths).toEqual([...strengths].sort((a, b) => b - a));
	});
	test("a 140 bpm waltz: subdivision 2, 3/4", () => {
		const d = analyse(extractFeatures(clickTrack(140, 3)));
		expect(Math.abs(d.tempo.bpm - 140)).toBeLessThan(1.5);
		expect(d.tempo.subdivision).toBe(2);
		expect(d.meter.value).toBe("3/4");
	});
	/** One bar of 6/8 in dotted beats (an eighth is a third), accented 3+3, the other eighths at `light`. */
	const sixEight = (light: number): [number, number][] =>
		[0, 1, 2, 3, 4, 5].map((e) => [e / 3, e === 0 ? 1 : e === 3 ? 0.8 : light]);
	test("6/8 at a dotted-quarter 80 with light eighths: the dotted beat as a straight pulse, never 6/8 (Study 40)", () => {
		// Light eighths: the autocorrelation peaks at three eighths (80). The detector no longer
		// names 6/8 (stem-bench Study 40: its call was false on 63 of 223 plain 4/4 songs and
		// protected no bar); the meter is the musician's to declare, the ladder keeps the eighths.
		const hits = sixEight(0.1);
		const d = analyse(extractFeatures(pattern(80, 2, hits)));
		expect(Math.abs(d.tempo.bpm - 80)).toBeLessThan(1.5);
		expect(d.tempo.subdivision).toBe(2);
		expect(d.meter.value).not.toBe("6/8");
		expect(Math.abs(rung(d, 3)!.bpm - 240)).toBeLessThan(3);
		expect(rung(d, 3)!.strength).toBeGreaterThan(0.5);
	});
	test("6/8 at 80 where the autocorrelation picks two eighths (120) first: left at 120, straight", () => {
		// Louder eighths: the bare peak sits at two eighths, 1.5× the dotted beat. The super-beat
		// re-pick to 80 went with the 6/8 call (Study 40); the read stays at the first pulse.
		const hits = sixEight(0.2);
		const d = analyse(extractFeatures(pattern(80, 2, hits)));
		expect(Math.abs(d.tempo.bpm - 120)).toBeLessThan(1.5);
		expect(d.tempo.subdivision).toBe(2);
		expect(d.meter.value).not.toBe("6/8");
		// The ladder still carries the eighths (×2) and the dotted beat (×⅔) for a musician to pick.
		expect(Math.abs(rung(d, 2)!.bpm - 240)).toBeLessThan(3);
		expect(rung(d, 2)!.strength).toBeGreaterThan(0.5);
		expect(Math.abs(rung(d, 2 / 3)!.bpm - 80)).toBeLessThan(3);
	});
	test("swung 4/4 at 100 (off-beats at two thirds): subdivision 2, 4/4", () => {
		const hits: [number, number][] = [0, 1, 2, 3].flatMap((b): [number, number][] => [
			[b, b === 0 ? 1 : 0.7],
			[b + 2 / 3, 0.5],
		]);
		const d = analyse(extractFeatures(pattern(100, 4, hits)));
		expect(Math.abs(d.tempo.bpm - 100)).toBeLessThan(1.5);
		expect(d.tempo.subdivision).toBe(2);
		expect(d.meter.value).toBe("4/4");
	});
	test("silence: no tempo, no alternates", () => {
		const d = analyse(extractFeatures(fakeAudioBuffer([new Float32Array(10 * SR)], SR)));
		expect(d.tempo).toEqual({ bpm: 0, confidence: 0, subdivision: 2, alternates: [] });
		expect(d.meter.value).toBe("4/4");
	});
});

describe("key", () => {
	test("C major and A minor triads", () => {
		expect(detectKey(extractFeatures(chord([60, 64, 67, 72, 76])).chroma).value).toBe("C major");
		expect(detectKey(extractFeatures(chord([57, 60, 64, 69, 72])).chroma).value).toBe("A minor");
	});
	test("a D major scale", () => {
		expect(detectKey(extractFeatures(chord([62, 64, 66, 67, 69, 71, 73, 74])).chroma).value).toBe(
			"D major",
		);
	});
	test("silence is no key", () => {
		expect(detectKey(new Float32Array(12)).value).toBe("");
	});
});

describe("what is not a note has no say in the key", { timeout: 60_000 }, () => {
	/** White noise, the same from run to run. */
	function noise(seconds: number, level: number, rate = SR, seed = 7): Float32Array {
		let s = seed;
		const data = new Float32Array(seconds * rate);
		for (let i = 0; i < data.length; i++)
			data[i] = (((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1) * level;
		return data;
	}
	/**
	 * A I–IV–V–vi progression from `root`, two seconds a chord, each chord
	 * sounding only the first `duty` of its time and decaying, as a strummed
	 * or plucked part does; `under` is added over the whole length (a hum, a
	 * noise floor).
	 */
	function song(root: number, duty: number, under: (data: Float32Array) => void, seconds = 60) {
		const data = new Float32Array(seconds * SR);
		const chords = [
			[0, 4, 7],
			[5, 9, 12],
			[7, 11, 14],
			[-3, 0, 4],
		].map((c) => c.map((step) => root + step));
		for (let c = 0; c * 2 < seconds; c++) {
			const from = c * 2 * SR;
			const to = from + Math.floor(2 * SR * duty);
			for (const m of [...chords[c % 4]!, chords[c % 4]![0]! - 12]) {
				const f = 440 * 2 ** ((m - 69) / 12);
				for (const [h, g] of [
					[1, 0.1],
					[2, 0.05],
					[3, 0.03],
				] as const)
					for (let i = from; i < to; i++)
						data[i] +=
							g * Math.sin((2 * Math.PI * f * h * i) / SR) * Math.exp((-3 * (i - from)) / SR);
			}
		}
		under(data);
		return fakeAudioBuffer([data], SR);
	}
	/** Mains hum at `mains` Hz with its harmonics, `db` under full scale. */
	const hum = (mains: number, db: number) => (data: Float32Array) => {
		const level = 10 ** (db / 20);
		for (const [h, g] of [1, 0.7, 0.5, 0.3, 0.25, 0.15, 0.1, 0.1].entries())
			for (let i = 0; i < data.length; i++)
				data[i] += level * g * Math.sin((2 * Math.PI * mains * (h + 1) * i) / SR);
	};
	/** The key an upload would set: the best path through ten-second windows. */
	const uploadKey = (buffer: AudioBuffer) =>
		detectKeys(
			extractKeySegments(
				buffer,
				Array.from({ length: Math.floor(buffer.duration / 10) }, (_, i) => i * 10),
			),
		).map((k) => k.value);

	test.each([32_000, 44_100, 48_000])(
		"noise leans to no pitch class at %i Hz (it leaned to B: the top of the band owned the most bins)",
		(rate) => {
			const { chroma } = extractFeatures(fakeAudioBuffer([noise(30, 0.1, rate)], rate));
			const [low, high] = [Math.min(...chroma), Math.max(...chroma)];
			// What is left is the grain of the lowest bins (a semitone there is one bin or two); it was 1.8 to 1.95, rising class by class to B.
			expect(high / low).toBeLessThan(1.4);
		},
	);

	test("noise that falls off with frequency (a room, a kit) does not pile onto the band's lowest notes", () => {
		// Brown noise: white, summed with a leak.
		const white = noise(30, 0.02);
		const brown = new Float32Array(white.length);
		for (let i = 1; i < brown.length; i++) brown[i] = 0.995 * brown[i - 1]! + white[i]!;
		const { chroma } = extractFeatures(fakeAudioBuffer([brown], SR));
		const mean = chroma.reduce((a, b) => a + b, 0) / 12;
		// A, B♭ and B: the bottom of the band, and where unweighted bins put the most.
		for (const c of [9, 10, 11]) expect(chroma[c]! / mean).toBeLessThan(1.15);
	});

	test("mains hum in the rests does not make the key B (60 Hz and its harmonics sit on B and F♯)", () => {
		// 60 Hz hum 50 dB under full scale, under a part in G that sounds half the time.
		const g = song(67, 0.5, hum(60, -50));
		expect(uploadKey(g)).toEqual(["G major"]);
		expect(analyse(extractFeatures(g)).key.value).toBe("G major");
		// … and under one in C that sounds a quarter of the time.
		const c = song(60, 0.25, hum(60, -50));
		expect(uploadKey(c)).toEqual(["C major"]);
		expect(analyse(extractFeatures(c)).key.value).toBe("C major");
	});

	test("a noise floor in the rests does not vote either", () => {
		const floor = noise(60, 0.001);
		const e = song(63, 0.25, (data) => {
			for (let i = 0; i < data.length; i++) data[i] += floor[i]!;
		});
		expect(uploadKey(e)).toEqual(["E♭ major"]);
	});

	test("the same part with nothing under it reads the same (the gate takes nothing from the music)", () => {
		expect(uploadKey(song(67, 0.5, () => {}))).toEqual(["G major"]);
		expect(uploadKey(song(60, 0.25, () => {}))).toEqual(["C major"]);
	});
});

describe("several keys", { timeout: 30_000 }, () => {
	/** Two chords one after the other in one buffer: C major for the first half, then E♭ major. */
	function twoChords(): AudioBuffer {
		const seconds = 12;
		const data = new Float32Array(seconds * SR);
		const half = (seconds / 2) * SR;
		const play = (midi: number[], from: number, to: number) => {
			for (const m of midi) {
				const f = 440 * 2 ** ((m - 69) / 12);
				for (let i = from; i < to; i++) data[i] += 0.2 * Math.sin((2 * Math.PI * f * i) / SR);
			}
		};
		play([60, 64, 67, 72, 76], 0, half);
		play([63, 67, 70, 75, 79], half, data.length);
		return fakeAudioBuffer([data], SR);
	}
	test("a key per section: C major then E♭ major, and one change when the halves are one section", () => {
		const segments = combineKeySegments([extractKeySegments(twoChords(), [0, 6])]);
		expect(segments.map((s) => s.start)).toEqual([0, 6]);
		const keys = detectKeys(segments);
		expect(keys.map((k) => [k.start, k.value])).toEqual([
			[0, "C major"],
			[6, "E♭ major"],
		]);
		// The same halves split into four: the repeated keys merge into the same two changes.
		expect(detectKeys(extractKeySegments(twoChords(), [0, 3, 6, 9])).map((k) => k.value)).toEqual([
			"C major",
			"E♭ major",
		]);
	});
});
