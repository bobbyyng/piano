export type Accidental = '#' | 'b' | '##' | 'bb';

export type StaffNote = {
	letter: 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';
	octave: number;
	accidental?: Accidental;
};

type ChordTone = {
	degree: number;
	interval: number;
};

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const NATURAL_SEMITONES: Record<(typeof LETTERS)[number], number> = {
	C: 0,
	D: 2,
	E: 4,
	F: 5,
	G: 7,
	A: 9,
	B: 11,
};

const DEGREE_STEPS: Record<number, number> = {
	1: 0,
	2: 1,
	3: 2,
	4: 3,
	5: 4,
	6: 5,
	7: 6,
	9: 8,
	11: 10,
	13: 12,
};

const MAJOR_DEGREE_INTERVALS: Record<number, number> = {
	1: 0,
	2: 2,
	3: 4,
	4: 5,
	5: 7,
	6: 9,
	7: 11,
	9: 14,
	11: 17,
	13: 21,
};

export function normalizeChordSymbol(symbol: string): string {
	return symbol.replace(/\s+/g, '').replace(/♯/g, '#').replace(/♭/g, 'b');
}

function accidentalOffset(accidental: string): number {
	if (accidental === '#') return 1;
	if (accidental === 'b') return -1;
	if (accidental === '##') return 2;
	if (accidental === 'bb') return -2;
	return 0;
}

function pitchValue(note: StaffNote): number {
	return note.octave * 12 + NATURAL_SEMITONES[note.letter] + accidentalOffset(note.accidental ?? '');
}

function spellDegree(
	rootLetter: (typeof LETTERS)[number],
	rootSemitone: number,
	rootOctave: number,
	tone: ChordTone,
): StaffNote {
	const rootIndex = LETTERS.indexOf(rootLetter);
	const step = DEGREE_STEPS[tone.degree];
	const letterIndex = (rootIndex + step) % 7;
	const letter = LETTERS[letterIndex];
	const octave = rootOctave + Math.floor((rootIndex + step) / 7);
	const target = rootSemitone + tone.interval;
	const natural = NATURAL_SEMITONES[letter];
	let diff = ((target - natural) % 12 + 12) % 12;
	if (diff > 6) diff -= 12;

	if (diff === 0) return { letter, octave };
	if (diff === 1) return { letter, octave, accidental: '#' };
	if (diff === -1) return { letter, octave, accidental: 'b' };
	if (diff === 2) return { letter, octave, accidental: '##' };
	if (diff === -2) return { letter, octave, accidental: 'bb' };

	throw new Error(`Cannot spell degree ${tone.degree} from ${rootLetter}`);
}

function take(source: string, token: string): [boolean, string] {
	return source.startsWith(token) ? [true, source.slice(token.length)] : [false, source];
}

function parseSuffix(suffix: string): ChordTone[] {
	let rest = suffix;
	let tones: ChordTone[] = [
		{ degree: 1, interval: 0 },
		{ degree: 3, interval: 4 },
		{ degree: 5, interval: 7 },
	];

	const setThird = (interval: number) => {
		tones = tones.map((tone) => (tone.degree === 3 ? { ...tone, interval } : tone));
	};
	const setFifth = (interval: number) => {
		tones = tones.map((tone) => (tone.degree === 5 ? { ...tone, interval } : tone));
	};
	const addDegree = (degree: number, interval: number) => {
		if (!tones.some((tone) => tone.degree === degree)) {
			tones.push({ degree, interval });
		}
	};

	let matched = false;
	[matched, rest] = take(rest, 'm7b5');
	if (matched) {
		setThird(3);
		setFifth(6);
		addDegree(7, 10);
	} else {
		[matched, rest] = take(rest, 'm(maj7)');
		if (!matched) [matched, rest] = take(rest, 'mmaj7');
		if (matched) {
			setThird(3);
			addDegree(7, 11);
		} else {
			[matched, rest] = take(rest, 'dim7');
			if (!matched) [matched, rest] = take(rest, 'o7');
			if (matched) {
				setThird(3);
				setFifth(6);
				addDegree(7, 9);
			} else {
				[matched, rest] = take(rest, 'dim');
				if (!matched) [matched, rest] = take(rest, 'o');
				if (matched) {
					setThird(3);
					setFifth(6);
				} else {
					[matched, rest] = take(rest, 'aug');
					if (!matched) [matched, rest] = take(rest, '+');
					if (matched) {
						setFifth(8);
					} else {
						[matched, rest] = take(rest, 'maj');
						const isMajorWord = matched;
						[matched, rest] = take(rest, 'min');
						const isMinorWord = matched;
						if (!isMinorWord) {
							[matched, rest] = take(rest, 'm');
						}
						const isMinor = isMinorWord || matched;
						if (!isMinor) {
							[matched, rest] = take(rest, '-');
						}
						const minor = isMinor || matched;

						if (minor) setThird(3);

						const extension = rest.match(/^(13|11|9|7|6)/);
						if (extension) {
							const value = Number(extension[1]);
							rest = rest.slice(extension[1].length);
							if (value === 6) {
								addDegree(6, 9);
							} else {
								addDegree(7, isMajorWord ? 11 : 10);
								if (value >= 9) addDegree(9, 14);
								if (value >= 11) addDegree(11, 17);
								if (value >= 13) addDegree(13, 21);
							}
						} else if (isMajorWord) {
							throw new Error(`Unsupported chord suffix: ${suffix}`);
						}
					}
				}
			}
		}
	}

	[matched, rest] = take(rest, 'sus4');
	if (matched) {
		tones = tones.filter((tone) => tone.degree !== 3);
		addDegree(4, 5);
	} else {
		[matched, rest] = take(rest, 'sus2');
		if (matched) {
			tones = tones.filter((tone) => tone.degree !== 3);
			addDegree(2, 2);
		} else {
			[matched, rest] = take(rest, 'sus');
			if (matched) {
				tones = tones.filter((tone) => tone.degree !== 3);
				addDegree(4, 5);
			}
		}
	}

	const addMatch = rest.match(/^add(13|11|9|6|4|2)/);
	if (addMatch) {
		const degree = Number(addMatch[1]);
		addDegree(degree, MAJOR_DEGREE_INTERVALS[degree]);
		rest = rest.slice(addMatch[0].length);
	}

	if (rest.length > 0) {
		throw new Error(`Unsupported chord suffix: ${suffix}`);
	}

	return tones.sort((a, b) => a.degree - b.degree);
}

function applyParentheses(tones: ChordTone[], content: string): ChordTone[] {
	let next = [...tones];
	const parts = content.split(',').map((part) => part.trim()).filter(Boolean);

	for (const part of parts) {
		if (part === 'sus' || part === 'sus4') {
			next = next.filter((tone) => tone.degree !== 3);
			if (!next.some((tone) => tone.degree === 4)) next.push({ degree: 4, interval: 5 });
			continue;
		}

		if (part === 'sus2') {
			next = next.filter((tone) => tone.degree !== 3);
			if (!next.some((tone) => tone.degree === 2)) next.push({ degree: 2, interval: 2 });
			continue;
		}

		if (part === 'maj7') {
			const seventh = next.find((tone) => tone.degree === 7);
			if (seventh) {
				seventh.interval = 11;
			} else {
				next.push({ degree: 7, interval: 11 });
			}
			continue;
		}

		const omit = part.match(/^omit(\d+)$/);
		if (omit) {
			next = next.filter((tone) => tone.degree !== Number(omit[1]));
			continue;
		}

		const alter = part.match(/^([#b])(\d+)$/);
		if (alter) {
			const degree = Number(alter[2]);
			const delta = alter[1] === '#' ? 1 : -1;
			const existing = next.find((tone) => tone.degree === degree);
			if (existing) {
				existing.interval += delta;
			} else {
				next.push({ degree, interval: MAJOR_DEGREE_INTERVALS[degree] + delta });
			}
			continue;
		}

		throw new Error(`Unsupported chord alteration: ${part}`);
	}

	return next.sort((a, b) => a.degree - b.degree);
}

function parseBass(bass: string): { letter: (typeof LETTERS)[number]; accidental: string } {
	const match = bass.match(/^([A-G])([#b]?)$/);
	if (!match) {
		throw new Error(`Unsupported bass note: ${bass}`);
	}

	return {
		letter: match[1] as (typeof LETTERS)[number],
		accidental: match[2],
	};
}

export function chordToNotes(symbol: string): StaffNote[] {
	const key = normalizeChordSymbol(symbol);
	const [main, bassText] = key.split('/');
	const match = main.match(/^([A-G])([#b]?)([^()]*)?(?:\(([^)]*)\))?$/);

	if (!match) {
		throw new Error(`Unsupported chord symbol: ${symbol}`);
	}

	const [, rootLetter, rootAccidental, suffix = '', parentheses] = match;
	const letter = rootLetter as (typeof LETTERS)[number];
	const rootSemitone = NATURAL_SEMITONES[letter] + accidentalOffset(rootAccidental);
	let tones = parseSuffix(suffix);

	if (parentheses) {
		tones = applyParentheses(tones, parentheses);
	}

	let notes = tones.map((tone) => spellDegree(letter, rootSemitone, 4, tone));

	if (bassText) {
		const bass = parseBass(bassText);
		const bassSemitone = NATURAL_SEMITONES[bass.letter] + accidentalOffset(bass.accidental);
		const existing = notes.find(
			(note) =>
				note.letter === bass.letter && (note.accidental ?? '') === bass.accidental,
		);

		if (existing) {
			notes = notes.filter((note) => note !== existing);
			notes.unshift({ ...existing, octave: existing.octave > 4 ? existing.octave - 1 : 3 });
		} else {
			notes.unshift({
				letter: bass.letter,
				octave: 3,
				...(bass.accidental ? { accidental: bass.accidental as Accidental } : {}),
			});
		}
	}

	return notes.sort((a, b) => pitchValue(a) - pitchValue(b));
}

/**
 * Voice a chord for the bass clef: close position around the top of the bass staff.
 * - Slash chords whose bass is a chord tone become inversions (e.g. G/B -> B3 D4 G4).
 * - The lowest note is placed between D3 and C#4 so a progression stays compact.
 */
export function chordToBassVoicing(symbol: string): StaffNote[] {
	const key = normalizeChordSymbol(symbol);
	const [main, bassText] = key.split('/');
	let notes = chordToNotes(symbol);

	if (bassText) {
		const bass = parseBass(bassText);
		const sameNote = (note: StaffNote) =>
			note.letter === bass.letter && (note.accidental ?? '') === bass.accidental;
		const isChordTone = chordToNotes(main).some(sameNote);
		const bassNote = notes.find(sameNote);

		// Fold the upper tones into the octave above the bass (only for plain triads/sevenths).
		if (isChordTone && bassNote && notes.length <= 4) {
			const bassValue = pitchValue(bassNote);
			notes = notes.map((note) => {
				if (note === bassNote) return note;
				let value = pitchValue(note);
				let octave = note.octave;
				while (value <= bassValue) {
					value += 12;
					octave += 1;
				}
				while (value > bassValue + 12) {
					value -= 12;
					octave -= 1;
				}
				return { ...note, octave };
			});
		}
	}

	// Lowest note window: D3 (pitch 38) to C#4 (pitch 49), counting C0 as 0.
	const lowest = Math.min(...notes.map(pitchValue));
	const shift = Math.floor((49 - lowest) / 12);

	return notes
		.map((note) => shiftOctave(note, shift))
		.sort((a, b) => pitchValue(a) - pitchValue(b));
}

export function shiftOctave(note: StaffNote, octaves: number): StaffNote {
	return { ...note, octave: note.octave + octaves };
}

export function formatNote(note: StaffNote): string {
	return `${note.letter}${note.accidental ?? ''}${note.octave}`;
}

export function parseStaffNote(symbol: string): StaffNote {
	const match = normalizeChordSymbol(symbol).match(/^([A-G])([#b]?)(\d)$/);
	if (!match) {
		throw new Error(`Unsupported note symbol: ${symbol}`);
	}

	return {
		letter: match[1] as StaffNote['letter'],
		octave: Number(match[3]),
		...(match[2] ? { accidental: match[2] as Accidental } : {}),
	};
}

const MIDI_PITCH_CLASSES: Array<Pick<StaffNote, 'letter' | 'accidental'>> = [
	{ letter: 'C' },
	{ letter: 'C', accidental: '#' },
	{ letter: 'D' },
	{ letter: 'D', accidental: '#' },
	{ letter: 'E' },
	{ letter: 'F' },
	{ letter: 'F', accidental: '#' },
	{ letter: 'G' },
	{ letter: 'G', accidental: '#' },
	{ letter: 'A' },
	{ letter: 'A', accidental: '#' },
	{ letter: 'B' },
];

export function midiToStaffNote(midi: number): StaffNote {
	const pitch = MIDI_PITCH_CLASSES[((midi % 12) + 12) % 12];
	return {
		letter: pitch.letter,
		octave: Math.floor(midi / 12) - 1,
		...(pitch.accidental ? { accidental: pitch.accidental } : {}),
	};
}

export type ScaleMode =
	| 'major'
	| 'natural-minor'
	| 'harmonic-minor'
	| 'melodic-minor'
	| 'major-pentatonic'
	| 'minor-pentatonic'
	| 'shang'
	| 'jue'
	| 'zhi'
	| 'dominant-pentatonic'
	| 'hirajoshi'
	| 'in-sen'
	| 'iwato'
	| 'kumoi';

const SCALE_PATTERNS: Record<ScaleMode, { letterSteps: number[]; semitoneSteps: number[] }> = {
	major: { letterSteps: [1, 1, 1, 1, 1, 1, 1], semitoneSteps: [2, 2, 1, 2, 2, 2, 1] },
	'natural-minor': { letterSteps: [1, 1, 1, 1, 1, 1, 1], semitoneSteps: [2, 1, 2, 2, 1, 2, 2] },
	'harmonic-minor': { letterSteps: [1, 1, 1, 1, 1, 1, 1], semitoneSteps: [2, 1, 2, 2, 1, 3, 1] },
	'melodic-minor': { letterSteps: [1, 1, 1, 1, 1, 1, 1], semitoneSteps: [2, 1, 2, 2, 2, 2, 1] },
	'major-pentatonic': { letterSteps: [1, 1, 2, 1, 2], semitoneSteps: [2, 2, 3, 2, 3] },
	'minor-pentatonic': { letterSteps: [2, 1, 1, 2, 1], semitoneSteps: [3, 2, 2, 3, 2] },
	shang: { letterSteps: [1, 2, 1, 2, 1], semitoneSteps: [2, 3, 2, 3, 2] },
	jue: { letterSteps: [2, 1, 2, 1, 1], semitoneSteps: [3, 2, 3, 2, 2] },
	zhi: { letterSteps: [1, 2, 1, 1, 2], semitoneSteps: [2, 3, 2, 2, 3] },
	'dominant-pentatonic': { letterSteps: [1, 1, 2, 2, 1], semitoneSteps: [2, 2, 3, 3, 2] },
	hirajoshi: { letterSteps: [1, 1, 2, 1, 2], semitoneSteps: [2, 1, 4, 1, 4] },
	'in-sen': { letterSteps: [1, 2, 1, 2, 1], semitoneSteps: [1, 4, 2, 3, 2] },
	iwato: { letterSteps: [1, 2, 1, 2, 1], semitoneSteps: [1, 4, 1, 4, 2] },
	kumoi: { letterSteps: [1, 1, 2, 1, 2], semitoneSteps: [2, 1, 4, 2, 3] },
};

export function scaleNotes(rootSymbol: string, mode: ScaleMode = 'major'): StaffNote[] {
	const match = normalizeChordSymbol(rootSymbol).match(/^([A-G])([#b]?)$/);
	if (!match) {
		throw new Error(`Unsupported scale root: ${rootSymbol}`);
	}

	const rootLetter = match[1] as StaffNote['letter'];
	const rootAccidental = match[2];
	const root: StaffNote = {
		letter: rootLetter,
		octave: 4,
		...(rootAccidental ? { accidental: rootAccidental as Accidental } : {}),
	};
	const notes = [root];
	const pattern = SCALE_PATTERNS[mode];
	let letterIndex = LETTERS.indexOf(rootLetter);
	let octave = 4;
	let semitone =
		NATURAL_SEMITONES[rootLetter] + accidentalOffset(rootAccidental) + 12 * 4;

	pattern.semitoneSteps.forEach((step, index) => {
		const previousIndex = letterIndex;
		letterIndex = (letterIndex + pattern.letterSteps[index]) % 7;
		if (letterIndex <= previousIndex) octave += 1;
		semitone += step;

		const letter = LETTERS[letterIndex];
		const natural = NATURAL_SEMITONES[letter] + 12 * octave;
		const diff = semitone - natural;

		if (diff === 0) {
			notes.push({ letter, octave });
		} else if (diff === 1) {
			notes.push({ letter, octave, accidental: '#' });
		} else if (diff === -1) {
			notes.push({ letter, octave, accidental: 'b' });
		} else if (diff === 2) {
			notes.push({ letter, octave, accidental: '#' });
		} else if (diff === -2) {
			notes.push({ letter, octave, accidental: 'b' });
		} else {
			throw new Error(`Cannot spell ${mode} scale from ${rootSymbol}`);
		}
	});

	return notes;
}

export function majorScaleNotes(rootSymbol: string): StaffNote[] {
	return scaleNotes(rootSymbol, 'major');
}
