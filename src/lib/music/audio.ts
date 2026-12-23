import type { Accidental, StaffNote } from './theory';

const LETTER_SEMITONES: Record<StaffNote['letter'], number> = {
	C: 0,
	D: 2,
	E: 4,
	F: 5,
	G: 7,
	A: 9,
	B: 11,
};

const ACCIDENTAL_OFFSET: Record<Accidental, number> = {
	'#': 1,
	b: -1,
	'##': 2,
	bb: -2,
};

const PIANO_SAMPLES = [
	{ file: 'A0', midi: 21 },
	{ file: 'C1', midi: 24 },
	{ file: 'Ds1', midi: 27 },
	{ file: 'Fs1', midi: 30 },
	{ file: 'A1', midi: 33 },
	{ file: 'C2', midi: 36 },
	{ file: 'Ds2', midi: 39 },
	{ file: 'Fs2', midi: 42 },
	{ file: 'A2', midi: 45 },
	{ file: 'C3', midi: 48 },
	{ file: 'Ds3', midi: 51 },
	{ file: 'Fs3', midi: 54 },
	{ file: 'A3', midi: 57 },
	{ file: 'C4', midi: 60 },
	{ file: 'Ds4', midi: 63 },
	{ file: 'Fs4', midi: 66 },
	{ file: 'A4', midi: 69 },
	{ file: 'C5', midi: 72 },
	{ file: 'Ds5', midi: 75 },
	{ file: 'Fs5', midi: 78 },
	{ file: 'A5', midi: 81 },
	{ file: 'C6', midi: 84 },
	{ file: 'Ds6', midi: 87 },
	{ file: 'Fs6', midi: 90 },
	{ file: 'A6', midi: 93 },
	{ file: 'C7', midi: 96 },
	{ file: 'Ds7', midi: 99 },
	{ file: 'Fs7', midi: 102 },
	{ file: 'A7', midi: 105 },
	{ file: 'C8', midi: 108 },
] as const;

type PlaybackHandle = {
	stop: () => void;
};

let activePlayback: PlaybackHandle | null = null;
let playbackGeneration = 0;
let audioContext: AudioContext | null = null;
let sampleBuffers: Map<number, AudioBuffer> | null = null;
let sampleLoad: Promise<Map<number, AudioBuffer>> | null = null;

export const PLAYBACK_LEAD_IN = 0.04;
export const CHORD_DURATION = 1.45;
export const CHORD_GAP = 0.18;

export function getSequenceDuration(
	chordCount: number,
	chordDuration = CHORD_DURATION,
	gap = CHORD_GAP,
): number {
	if (chordCount <= 0) return 0;
	return PLAYBACK_LEAD_IN + chordCount * chordDuration + Math.max(chordCount - 1, 0) * gap;
}

export function getChordStartTime(
	index: number,
	chordDuration = CHORD_DURATION,
	gap = CHORD_GAP,
): number {
	return PLAYBACK_LEAD_IN + index * (chordDuration + gap);
}

function getAudioContext(): AudioContext {
	if (!audioContext) {
		audioContext = new AudioContext();
	}

	return audioContext;
}

export function noteToMidi(note: StaffNote): number {
	const accidental = note.accidental ? ACCIDENTAL_OFFSET[note.accidental] : 0;
	return (note.octave + 1) * 12 + LETTER_SEMITONES[note.letter] + accidental;
}

function midiToFrequency(midi: number): number {
	return 440 * 2 ** ((midi - 69) / 12);
}

async function loadPianoSamples(context: AudioContext): Promise<Map<number, AudioBuffer>> {
	if (sampleBuffers) return sampleBuffers;
	if (!sampleLoad) {
		sampleLoad = Promise.all(
			PIANO_SAMPLES.map(async (sample) => {
				const response = await fetch(`/piano/${sample.file}.mp3`);
				if (!response.ok) {
					throw new Error(`Failed to load piano sample ${sample.file}`);
				}

				const data = await response.arrayBuffer();
				const buffer = await context.decodeAudioData(data.slice(0));
				return [sample.midi, buffer] as const;
			}),
		).then((entries) => {
			sampleBuffers = new Map(entries);
			return sampleBuffers;
		});
	}

	return sampleLoad;
}

function nearestSampleMidi(midi: number, buffers: Map<number, AudioBuffer>): number {
	let closest = PIANO_SAMPLES[0].midi;
	let closestDistance = Math.abs(midi - closest);

	for (const sampleMidi of buffers.keys()) {
		const distance = Math.abs(midi - sampleMidi);
		if (distance < closestDistance) {
			closest = sampleMidi;
			closestDistance = distance;
		}
	}

	return closest;
}

function playPianoSample(
	context: AudioContext,
	destination: AudioNode,
	buffers: Map<number, AudioBuffer>,
	midi: number,
	startTime: number,
	duration: number,
	sources: AudioBufferSourceNode[],
) {
	const sampleMidi = nearestSampleMidi(midi, buffers);
	const buffer = buffers.get(sampleMidi);
	if (!buffer) return;

	const source = context.createBufferSource();
	const gain = context.createGain();
	source.buffer = buffer;
	source.playbackRate.setValueAtTime(2 ** ((midi - sampleMidi) / 12), startTime);
	gain.gain.setValueAtTime(0.0001, startTime);
	gain.gain.exponentialRampToValueAtTime(0.85, startTime + 0.01);
	gain.gain.setValueAtTime(0.85, startTime + Math.max(duration - 0.12, 0.05));
	gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
	source.connect(gain);
	gain.connect(destination);
	source.start(startTime);
	source.stop(startTime + duration + 0.04);
	sources.push(source);
}

function playPianoTone(
	context: AudioContext,
	destination: AudioNode,
	frequency: number,
	startTime: number,
	duration: number,
) {
	const master = context.createGain();
	master.gain.setValueAtTime(0.0001, startTime);
	master.gain.exponentialRampToValueAtTime(0.22, startTime + 0.012);
	master.gain.exponentialRampToValueAtTime(0.08, startTime + 0.18);
	master.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
	master.connect(destination);

	const partials = [
		{ ratio: 1, gain: 1 },
		{ ratio: 2, gain: 0.28 },
		{ ratio: 3, gain: 0.1 },
		{ ratio: 4, gain: 0.04 },
	];

	for (const partial of partials) {
		const oscillator = context.createOscillator();
		const gain = context.createGain();
		oscillator.type = 'sine';
		oscillator.frequency.setValueAtTime(frequency * partial.ratio, startTime);
		gain.gain.setValueAtTime(partial.gain, startTime);
		oscillator.connect(gain);
		gain.connect(master);
		oscillator.start(startTime);
		oscillator.stop(startTime + duration + 0.05);
	}
}

export async function preloadPianoSamples(): Promise<void> {
	const context = getAudioContext();
	try {
		await loadPianoSamples(context);
	} catch {
		// Playback can fall back to the synthesized tone.
	}
}

export function stopPianoPlayback() {
	activePlayback?.stop();
	activePlayback = null;
}

export async function playPianoMidi(midi: number, duration = 0.9): Promise<void> {
	const context = getAudioContext();
	if (context.state === 'suspended') {
		await context.resume();
	}

	let buffers: Map<number, AudioBuffer> | null = null;
	try {
		buffers = await loadPianoSamples(context);
	} catch {
		buffers = null;
	}

	const startTime = context.currentTime;
	const sources: AudioBufferSourceNode[] = [];

	if (buffers) {
		playPianoSample(context, context.destination, buffers, midi, startTime, duration, sources);
	} else {
		playPianoTone(context, context.destination, midiToFrequency(midi), startTime, duration);
	}
}

export async function playPianoNote(note: StaffNote, duration = 0.9): Promise<void> {
	await playPianoMidi(noteToMidi(note), duration);
}

export async function playPianoChords(
	chords: StaffNote[][],
	options?: {
		chordDuration?: number;
		gap?: number;
		onChordStart?: (index: number) => void;
		onEnded?: () => void;
		/** Called when this playback is interrupted (stopped or replaced by another playback). */
		onStopped?: () => void;
	},
): Promise<void> {
	stopPianoPlayback();
	const generation = ++playbackGeneration;

	const context = getAudioContext();
	if (context.state === 'suspended') {
		await context.resume();
	}

	let buffers: Map<number, AudioBuffer> | null = null;
	try {
		buffers = await loadPianoSamples(context);
	} catch {
		buffers = null;
	}

	const chordDuration = options?.chordDuration ?? CHORD_DURATION;
	const gap = options?.gap ?? CHORD_GAP;
	const output = context.createGain();
	output.gain.value = 0.9;
	output.connect(context.destination);

	let stopped = false;
	const timeouts: number[] = [];
	const sources: AudioBufferSourceNode[] = [];
	let finish: (() => void) | null = null;

	const stop = () => {
		if (stopped) return;
		stopped = true;
		for (const timeout of timeouts) {
			window.clearTimeout(timeout);
		}
		for (const source of sources) {
			try {
				source.stop();
			} catch {
				// Source may already have ended.
			}
		}
		output.gain.cancelScheduledValues(context.currentTime);
		output.gain.setTargetAtTime(0.0001, context.currentTime, 0.03);
		window.setTimeout(() => {
			output.disconnect();
			// Do not suspend if another playback has started in the meantime; that would mute it.
			if (generation === playbackGeneration) {
				void context.suspend();
			}
		}, 80);
		options?.onStopped?.();
		finish?.();
	};

	activePlayback = { stop };

	let cursor = context.currentTime + PLAYBACK_LEAD_IN;
	chords.forEach((notes, index) => {
		const startDelayMs = Math.max(0, (cursor - context.currentTime) * 1000);
		timeouts.push(
			window.setTimeout(() => {
				if (!stopped) options?.onChordStart?.(index);
			}, startDelayMs),
		);

		for (const note of notes) {
			const midi = noteToMidi(note);
			if (buffers) {
				playPianoSample(context, output, buffers, midi, cursor, chordDuration, sources);
			} else {
				playPianoTone(context, output, midiToFrequency(midi), cursor, chordDuration);
			}
		}

		cursor += chordDuration + gap;
	});

	const totalMs = Math.max(0, (cursor - context.currentTime) * 1000);
	await new Promise<void>((resolve) => {
		finish = resolve;
		timeouts.push(
			window.setTimeout(() => {
				if (!stopped) {
					activePlayback = null;
					options?.onEnded?.();
					void context.suspend();
				}
				resolve();
			}, totalMs),
		);
	});
}
