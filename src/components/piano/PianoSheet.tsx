import { useEffect, useId, useRef, useState } from 'react';
import {
	chordToBassVoicing,
	chordToNotes,
	formatNote,
	parseStaffNote,
	scaleNotes,
	shiftOctave,
	type ScaleMode,
	type StaffNote,
} from '../../lib/music/theory';
import {
	getChordStartTime,
	getSequenceDuration,
	playPianoChords,
	preloadPianoSamples,
	stopPianoPlayback,
} from '../../lib/music/audio';

type PianoSheetProps = {
	chords?: string[];
	scale?: string;
	mode?: ScaleMode;
	direction?: 'up' | 'down';
	notes?: string[];
	/** Defaults to 'bass' for chords and 'treble' for scales and single notes. */
	clef?: 'treble' | 'bass';
	/** Extra octave shift for generated chords/scales (bass-clef scales default to -1). */
	octaveShift?: number;
};

type SheetItem = {
	label: string;
	notes: StaffNote[];
};

type MeasureBox = {
	index: number;
	left: number;
	right: number;
};

const SCALE_DURATION = 0.55;
const SCALE_GAP = 0.08;

function toVexKey(note: StaffNote): string {
	return `${note.letter.toLowerCase()}/${note.octave}`;
}

function formatTime(seconds: number): string {
	const whole = Math.max(0, Math.floor(seconds));
	const minutes = Math.floor(whole / 60);
	const rest = whole % 60;
	return `${minutes}:${rest.toString().padStart(2, '0')}`;
}

function getSheetItems(
	chords: string[] | undefined,
	scale: string | undefined,
	mode: ScaleMode,
	direction: 'up' | 'down',
	notes: string[] | undefined,
	octaveShift: number,
	clef: 'treble' | 'bass',
): SheetItem[] {
	// Explicit notes are used as written; generated chords and scales are shifted.
	const shift = (list: StaffNote[]) =>
		octaveShift === 0 ? list : list.map((note) => shiftOctave(note, octaveShift));

	if (notes) {
		return notes.map((symbol) => {
			const note = parseStaffNote(symbol);
			return {
				label: formatNote(note).replace(/\d$/, ''),
				notes: [note],
			};
		});
	}

	if (scale) {
		const scaleTones = scaleNotes(scale, mode);
		const ordered = direction === 'down' ? [...scaleTones].reverse() : scaleTones;
		return ordered.map((note) => ({
			label: formatNote(note).replace(/\d$/, ''),
			notes: shift([note]),
		}));
	}

	return (chords ?? []).map((label) => ({
		label,
		notes: shift(clef === 'bass' ? chordToBassVoicing(label) : chordToNotes(label)),
	}));
}

export default function PianoSheet({
	chords,
	scale,
	mode = 'major',
	direction = 'up',
	notes,
	clef,
	octaveShift,
}: PianoSheetProps) {
	const containerRef = useRef<HTMLDivElement>(null);
	const measureBoxesRef = useRef<MeasureBox[]>([]);
	const reactId = useId();
	const elementId = `piano-sheet-${reactId.replace(/:/g, '')}`;
	const resolvedClef = clef ?? (scale || notes ? 'treble' : 'bass');
	// Bass-clef chords are voiced by chordToBassVoicing; only bass-clef scales need a default drop.
	const resolvedShift = octaveShift ?? (resolvedClef === 'bass' && scale ? -1 : 0);
	const items = getSheetItems(chords, scale, mode, direction, notes, resolvedShift, resolvedClef);
	const itemKey = `${resolvedClef}:${resolvedShift}:${items.map((item) => item.label).join('|')}`;
	const isScaleLike = Boolean(scale || notes);
	const noteDuration = isScaleLike ? SCALE_DURATION : undefined;
	const noteGap = isScaleLike ? SCALE_GAP : undefined;
	const [isPlaying, setIsPlaying] = useState(false);
	const [elapsed, setElapsed] = useState(0);
	const playIdRef = useRef(0);
	const frameRef = useRef<number | null>(null);
	const totalDuration = getSequenceDuration(items.length, noteDuration, noteGap);

	useEffect(() => {
		const container = containerRef.current;
		if (!container) {
			return;
		}

		let cancelled = false;

		async function draw() {
			const { BarlineType, Factory, VexFlow } = await import('vexflow');
			await VexFlow.loadFonts('Bravura', 'Academico');
			VexFlow.setFonts('Bravura', 'Academico');

			if (cancelled || !containerRef.current) {
				return;
			}

			containerRef.current.innerHTML = '';
			containerRef.current.id = elementId;

			const longestLabel = Math.max(...items.map((item) => item.label.length), 1);
			const firstWidth = Math.max(168, 88 + longestLabel * 10);
			const measureWidth = Math.max(isScaleLike ? 72 : 118, 48 + longestLabel * 10);
			const width = 16 + firstWidth + Math.max(items.length - 1, 0) * measureWidth;
			const height = 230;
			const vf = new Factory({
				renderer: {
					elementId,
					backend: 2,
					width,
					height,
					background: '#ffffff',
				},
			});

			const boxes: MeasureBox[] = [];
			let x = 8;
			items.forEach((item, index) => {
				const isFirst = index === 0;
				const isLast = index === items.length - 1;
				const staveWidth = isFirst ? firstWidth : measureWidth;
				const stave = vf.Stave({ x, y: 36, width: staveWidth });

				if (isFirst) {
					stave.addClef(resolvedClef);
				}

				if (isLast) {
					stave.setEndBarType(BarlineType.END);
				}

				const chord = vf.StaveNote({
					clef: resolvedClef,
					keys: item.notes.map(toVexKey),
					duration: 'w',
				});

				item.notes.forEach((note, noteIndex) => {
					if (note.accidental) {
						chord.addModifier(vf.Accidental({ type: note.accidental }), noteIndex);
					}
				});

				chord.addModifier(
					vf.ChordSymbol({ vJustify: 'top', hJustify: 'center' }).addText(item.label),
				);

				const voice = vf.Voice({ time: { numBeats: 4, beatValue: 4 } }).addTickables([chord]);
				vf.Formatter().joinVoices([voice]).formatToStave([voice], stave);
				boxes.push({ index, left: x, right: x + staveWidth });
				x += staveWidth;
			});

			vf.draw();
			measureBoxesRef.current = boxes;

			const host = containerRef.current;
			const svg = host.querySelector('svg');
			if (svg) {
				const box = svg.getBBox();
				const pad = 20;
				svg.setAttribute(
					'viewBox',
					`${box.x - pad} ${box.y - pad} ${box.width + pad * 2} ${box.height + pad * 2}`,
				);
				svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
				svg.removeAttribute('width');
				svg.removeAttribute('height');
				// VexFlow.resize() sets fixed px style.width on both the host and SVG,
				// which overflows phone viewports and stretches the page.
				host.style.width = '';
				host.style.height = '';
				svg.style.width = '100%';
				svg.style.height = 'auto';
				svg.style.maxWidth = '42rem';
			}
		}

		void draw();

		return () => {
			cancelled = true;
			container.innerHTML = '';
		};
	}, [itemKey, elementId, isScaleLike]);

	useEffect(() => {
		return () => {
			stopPianoPlayback();
			if (frameRef.current !== null) {
				cancelAnimationFrame(frameRef.current);
			}
		};
	}, []);

	function stopProgressClock() {
		if (frameRef.current !== null) {
			cancelAnimationFrame(frameRef.current);
			frameRef.current = null;
		}
	}

	function startProgressClock(playId: number, startIndex: number) {
		stopProgressClock();
		const startedAt = performance.now();
		const startOffset = getChordStartTime(startIndex, noteDuration, noteGap);

		const tick = () => {
			if (playId !== playIdRef.current) return;
			const nextElapsed = Math.min(
				totalDuration,
				startOffset + (performance.now() - startedAt) / 1000,
			);
			setElapsed(nextElapsed);
			if (nextElapsed < totalDuration) {
				frameRef.current = requestAnimationFrame(tick);
			}
		};

		setElapsed(startOffset);
		frameRef.current = requestAnimationFrame(tick);
	}

	async function playFrom(startIndex: number) {
		const playId = ++playIdRef.current;
		const sequence = items.slice(startIndex).map((item) => item.notes);
		setIsPlaying(true);
		await preloadPianoSamples();
		if (playId !== playIdRef.current) return;
		startProgressClock(playId, startIndex);
		await playPianoChords(sequence, {
			chordDuration: noteDuration,
			gap: noteGap,
			onEnded: () => {
				if (playId === playIdRef.current) {
					stopProgressClock();
					setIsPlaying(false);
					setElapsed(0);
				}
			},
			// Another sheet (or a restart) interrupted this playback: reset this sheet's UI.
			onStopped: () => {
				if (playId === playIdRef.current) {
					stopProgressClock();
					setIsPlaying(false);
					setElapsed(0);
				}
			},
		});
	}

	function handlePlayToggle() {
		if (isPlaying) {
			playIdRef.current += 1;
			stopPianoPlayback();
			stopProgressClock();
			setIsPlaying(false);
			setElapsed(0);
			return;
		}

		void playFrom(0);
	}

	function handleTimelineClick(event: React.MouseEvent<HTMLButtonElement>) {
		const rect = event.currentTarget.getBoundingClientRect();
		const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
		const targetTime = ratio * totalDuration;
		let startIndex = 0;

		for (let index = 0; index < items.length; index += 1) {
			if (targetTime >= getChordStartTime(index, noteDuration, noteGap)) {
				startIndex = index;
			}
		}

		void playFrom(startIndex);
	}

	function handleScoreClick(event: React.MouseEvent<HTMLDivElement>) {
		const svg = containerRef.current?.querySelector('svg');
		const boxes = measureBoxesRef.current;
		if (!svg || boxes.length === 0) return;

		const rect = svg.getBoundingClientRect();
		const viewBox = svg.viewBox.baseVal;
		const x =
			viewBox.width > 0
				? viewBox.x + ((event.clientX - rect.left) / rect.width) * viewBox.width
				: boxes[0].left;

		const hit =
			boxes.find((box) => x >= box.left && x <= box.right) ??
			boxes.reduce((closest, box) => {
				const closestDistance = Math.abs(x - (closest.left + closest.right) / 2);
				const boxDistance = Math.abs(x - (box.left + box.right) / 2);
				return boxDistance < closestDistance ? box : closest;
			});

		void playFrom(hit.index);
	}

	return (
		<section className="piano-sheet" aria-label={`五線譜：${items.map((item) => item.label).join('、')}`}>
			<div
				ref={containerRef}
				className="piano-sheet-score"
				onClick={handleScoreClick}
				role="img"
			/>
			<div className="piano-sheet-controls">
				<button type="button" className="piano-sheet-play" onClick={handlePlayToggle}>
					{isPlaying ? '停止' : '播放'}
				</button>
				<div className="piano-sheet-timeline-wrap">
					<button
						type="button"
						className="piano-sheet-timeline"
						onClick={handleTimelineClick}
						aria-label="播放時間軸"
					>
						<span
							className="piano-sheet-timeline-fill"
							style={{ width: `${totalDuration > 0 ? (elapsed / totalDuration) * 100 : 0}%` }}
						/>
					</button>
					{/* A span, not a p: the blog's `.body p` margin would push the time down. */}
					<span className="piano-sheet-time">
						{formatTime(elapsed)} / {formatTime(totalDuration)}
					</span>
				</div>
			</div>
			<style>{`
				.piano-sheet {
					margin: 1.25rem 0 0.5rem;
					max-width: 100%;
					min-width: 0;
				}
				.piano-sheet-score {
					display: flex;
					justify-content: center;
					align-items: center;
					max-width: 100%;
					min-width: 0;
					overflow-x: auto;
					-webkit-overflow-scrolling: touch;
					background: #fff;
					border: 1px solid var(--line);
					padding: 1.5rem;
					cursor: pointer;
					box-sizing: border-box;
				}
				.piano-sheet-score svg {
					display: block;
					/* Cap to the box so the viewBox intrinsic width cannot stretch the page */
					width: 100%;
					max-width: 42rem;
					height: auto;
					margin: 0 auto;
					flex: 0 1 auto;
					min-width: 0;
				}
				.piano-sheet-controls {
					display: flex;
					align-items: center;
					gap: 0.85rem;
					margin-top: 0.7rem;
					flex-wrap: wrap;
				}
				.piano-sheet-timeline-wrap {
					display: flex;
					align-items: center;
					align-self: center;
					height: 2rem;
					gap: 0.6rem;
					flex: 1;
					min-width: 12rem;
				}
				.piano-sheet-timeline {
					appearance: none;
					position: relative;
					flex: 1;
					height: 0.45rem;
					padding: 0;
					border: 0;
					border-radius: 999px;
					background: var(--line);
					cursor: pointer;
					overflow: hidden;
				}
				.piano-sheet-timeline-fill {
					display: block;
					height: 100%;
					background: var(--text);
				}
				.piano-sheet-time {
					margin: 0;
					min-width: 4.8rem;
					font-family: var(--font-mono);
					font-size: 0.75rem;
					line-height: 1;
					color: var(--text-muted);
					font-variant-numeric: tabular-nums;
				}
				.piano-sheet-play {
					appearance: none;
					border: 1px solid var(--text);
					border-radius: 999px;
					background: transparent;
					color: var(--text);
					font: inherit;
					font-size: 0.8125rem;
					line-height: 1;
					letter-spacing: 0.04em;
					display: inline-flex;
					align-items: center;
					justify-content: center;
					height: 2rem;
					padding: 0 0.95rem;
					cursor: pointer;
				}
				.piano-sheet-play:hover {
					border-color: var(--text-muted);
				}
			`}</style>
		</section>
	);
}
