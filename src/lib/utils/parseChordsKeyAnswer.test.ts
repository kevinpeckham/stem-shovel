import { describe, expect, test } from "vite-plus/test";
import { parseChordsKeyAnswer } from "./parseChordsKeyAnswer";

describe("parseChordsKeyAnswer", () => {
	test("one key, named as the stems' detector names it whatever the model's spelling", () => {
		expect(parseChordsKeyAnswer('{"keys":[{"start":0,"key":"E major"}]}', 300)).toEqual({
			keys: [{ start: 0, value: "E major" }],
			error: null,
		});
		expect(parseChordsKeyAnswer('{"keys":[{"start":0,"key":"Bb minor"}]}', 300).keys).toEqual([
			{ start: 0, value: "B♭ minor" },
		]);
		expect(parseChordsKeyAnswer('{"keys":[{"start":0,"key":"g# Minor"}]}', 300).keys).toEqual([
			{ start: 0, value: "A♭ minor" },
		]);
		expect(parseChordsKeyAnswer('{"keys":[{"start":0,"key":"D♭ major"}]}', 300).keys).toEqual([
			{ start: 0, value: "C♯ major" },
		]);
	});

	test("the JSON found inside prose or a code fence", () => {
		expect(
			parseChordsKeyAnswer(
				'The chords suggest:\n```json\n{"keys":[{"start":0,"key":"A major"},{"start":100.4,"key":"B major"}]}\n```',
				160,
			).keys,
		).toEqual([
			{ start: 0, value: "A major" },
			{ start: 100.4, value: "B major" },
		]);
	});

	test("the first key begins the song; a key repeated in a row is one change; changes come back in order", () => {
		expect(
			parseChordsKeyAnswer(
				'{"keys":[{"start":90,"key":"D major"},{"start":4,"key":"C major"},{"start":40,"key":"C major"}]}',
				200,
			).keys,
		).toEqual([
			{ start: 0, value: "C major" },
			{ start: 90, value: "D major" },
		]);
	});

	test("an answer that is not that shape is refused with the reason", () => {
		expect(parseChordsKeyAnswer("E major", 100)).toEqual({
			keys: null,
			error: "no JSON in the answer",
		});
		expect(parseChordsKeyAnswer('{"keys":[}', 100)).toEqual({
			keys: null,
			error: "JSON parse failed",
		});
		expect(parseChordsKeyAnswer('{"keys":[]}', 100).error).toBe("no keys in the answer");
		expect(parseChordsKeyAnswer('{"key":"E major"}', 100).error).toBe("no keys in the answer");
		expect(parseChordsKeyAnswer('{"keys":[{"start":0,"key":"E mixolydian"}]}', 100).error).toBe(
			'not a major or minor key: "E mixolydian"',
		);
		expect(parseChordsKeyAnswer('{"keys":[{"start":"soon","key":"E major"}]}', 100).error).toBe(
			"a key without a start time",
		);
	});

	test("a change past the end of the recording, or more changes than a song has, is refused", () => {
		expect(
			parseChordsKeyAnswer(
				'{"keys":[{"start":0,"key":"E major"},{"start":400,"key":"A major"}]}',
				300,
			).error,
		).toBe("a key starts after the recording ends");
		const many = Array.from({ length: 9 }, (_, i) => ({
			start: i * 10,
			key: i % 2 ? "C major" : "G major",
		}));
		expect(parseChordsKeyAnswer(JSON.stringify({ keys: many }), 300).error).toBe(
			"more than 8 keys",
		);
	});
});
