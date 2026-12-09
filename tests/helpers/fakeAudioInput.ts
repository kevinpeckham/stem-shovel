import { vi } from "vite-plus/test";

/**
 * A microphone and just enough Web Audio for the tuner's input
 * (src/lib/machines/tuner/input.ts), in jsdom: `getUserMedia` answers with
 * a stream of one track, `AudioContext` makes analysers that read whatever
 * `play` sets (a sine) or `playRecording` and `seek` set (a recording, the
 * window that starts where `seek` put it), and every connect, disconnect,
 * track stop and context close is counted; `setDevices` is what the browser lists. `holdPrompt` keeps the permission prompt open until the test
 * answers it. Call `restore` after each test.
 */
type Signal = { frequency: number; amplitude: number };

export function fakeAudioInput() {
	const state = {
		connected: [] as { from: unknown; to: unknown }[],
		disconnected: [] as { from: unknown; to: unknown }[],
		stoppedTracks: 0,
		closedContexts: 0,
		session: { type: "auto" },
		signal: { frequency: 0, amplitude: 0 } as Signal,
		recording: null as Float32Array | null,
		position: 0,
		contextError: null as Error | null,
		analyserError: null as Error | null,
		heldPrompt: null as ((answer: "allow" | "deny") => void) | null,
		devices: [] as { kind: string; deviceId: string; label: string }[],
		deviceListeners: new Set<() => void>(),
	};

	function node() {
		const self = {
			connect: (to: unknown) => void state.connected.push({ from: self, to }),
			disconnect: (to: unknown) => void state.disconnected.push({ from: self, to }),
		};
		return self;
	}

	class FakeAudioContext {
		state = "running";
		sampleRate = 48000;
		constructor() {
			if (state.contextError) throw state.contextError;
		}
		createAnalyser() {
			return {
				...node(),
				fftSize: 2048,
				smoothingTimeConstant: 0.8,
				getFloatTimeDomainData(buffer: Float32Array) {
					if (state.analyserError) throw state.analyserError;
					if (state.recording) {
						buffer.fill(0);
						buffer.set(state.recording.subarray(state.position, state.position + buffer.length));
						return;
					}
					const { frequency, amplitude } = state.signal;
					for (let i = 0; i < buffer.length; i++)
						buffer[i] = amplitude * Math.sin((2 * Math.PI * frequency * i) / 48000);
				},
			};
		}
		createMediaStreamSource() {
			return node();
		}
		resume() {
			return Promise.resolve();
		}
		close() {
			state.closedContexts++;
			return Promise.resolve();
		}
	}

	const tracks: { readyState: "live" | "ended"; stop: () => void }[] = [];
	const stream = () => {
		const track = {
			readyState: "live" as "live" | "ended",
			stop: () => void state.stoppedTracks++,
		};
		tracks.push(track);
		return {
			getTracks: () => [track],
			getAudioTracks: () => [{ ...track, label: "Fake microphone" }],
		};
	};
	const getUserMedia = vi.fn(
		() =>
			new Promise((resolve, reject) => {
				if (!state.heldPrompt) return resolve(stream());
				state.heldPrompt = (answer) =>
					answer === "allow"
						? resolve(stream())
						: reject(Object.assign(new Error("denied"), { name: "NotAllowedError" }));
			}),
	);

	const define = (name: string, value: unknown) =>
		Object.defineProperty(navigator, name, { configurable: true, value });
	define("mediaDevices", {
		getUserMedia,
		enumerateDevices: () => Promise.resolve(state.devices),
		addEventListener: (type: string, listener: () => void) => {
			if (type === "devicechange") state.deviceListeners.add(listener);
		},
		removeEventListener: (_type: string, listener: () => void) => {
			state.deviceListeners.delete(listener);
		},
	});
	define("audioSession", state.session);
	vi.stubGlobal("AudioContext", FakeAudioContext);

	return {
		get connected() {
			return state.connected;
		},
		get disconnected() {
			return state.disconnected;
		},
		get stoppedTracks() {
			return state.stoppedTracks;
		},
		get closedContexts() {
			return state.closedContexts;
		},
		session: state.session,
		getUserMedia,
		/** A node in a context of its own, as the Practice Amp's `inputTap()` returns. */
		tap: () => ({
			ctx: new FakeAudioContext() as unknown as AudioContext,
			node: node() as unknown as AudioNode,
		}),
		/** What every analyser reads from now on: a sine at this frequency and amplitude. */
		play: (signal: Signal) => {
			state.recording = null;
			state.signal = signal;
		},
		/** What every analyser reads from now on: this recording (48 kHz), from where `seek` last put it. */
		playRecording: (samples: Float32Array) => {
			state.recording = samples;
			state.position = 0;
		},
		/** The sample of the recording the next reading's window starts at. */
		seek: (sample: number) => {
			state.position = sample;
		},
		/** The next prompt waits; answer it with the function this returns. */
		holdPrompt: () => {
			state.heldPrompt = () => {};
			return (answer: "allow" | "deny") => state.heldPrompt?.(answer);
		},
		withoutMediaDevices: () => define("mediaDevices", undefined),
		/** `getUserMedia` rejects from now on with a DOMException-like error of this name. */
		rejectWith: (name: string, message = name) =>
			getUserMedia.mockImplementation(() =>
				Promise.reject(Object.assign(new Error(message), { name })),
			),
		/** What `enumerateDevices` answers from now on; `announce` tells the listeners of `devicechange`. */
		setDevices: (
			devices: { kind: string; deviceId: string; label: string }[],
			announce = false,
		) => {
			state.devices = devices;
			if (announce) state.deviceListeners.forEach((listener) => listener());
		},
		/** How many listeners of `devicechange` are attached now. */
		get deviceListeners() {
			return state.deviceListeners.size;
		},
		/** Every microphone track opened so far ends, as when the device is unplugged. */
		unplug: () => tracks.forEach((track) => (track.readyState = "ended")),
		audioContextThrows: (error: Error) => {
			state.contextError = error;
		},
		analysersThrow: (error: Error) => {
			state.analyserError = error;
		},
		restore: () => {
			define("mediaDevices", undefined);
			define("audioSession", undefined);
			vi.unstubAllGlobals();
		},
	};
}
