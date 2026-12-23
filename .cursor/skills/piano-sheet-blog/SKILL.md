---
name: piano-sheet-blog
description: Writes piano blog posts that show chord tones on a VexFlow piano staff. Use when creating or editing blog posts, chord examples, MDX notes, or any writing that would otherwise spell a chord as letters such as C = C E G.
---

# Piano sheet blog

When a post needs to show what notes are in a chord, put those notes on a piano staff. Do not write the chord tones as a plain letter list.

## Forbidden

Do not write examples like:

```md
`C` = C E G
`Cm` = C E♭ G
`C7` = C E G B♭
```

Chord symbols in running text are fine: `C`, `Cm`, `G7`.

## Required

1. Write the post as `.mdx` under `src/content/blog/`.
2. Import the staff component:

```mdx
import PianoSheet from '@/components/piano/PianoSheet';
```

3. Render the chord on a staff:

```mdx
<PianoSheet client:only="react" chords={['C']} />
```

4. Several chords can share one staff:

```mdx
<PianoSheet client:only="react" chords={['C', 'Am', 'G7', 'C']} />
```

5. When a post needs to show a scale, use the same staff:

```mdx
<PianoSheet client:only="react" scale="C" />
<PianoSheet client:only="react" scale="C" mode="natural-minor" />
<PianoSheet client:only="react" scale="C" mode="harmonic-minor" />
<PianoSheet client:only="react" scale="C" mode="melodic-minor" />
<PianoSheet client:only="react" scale="C" mode="major-pentatonic" />
<PianoSheet client:only="react" scale="C" mode="minor-pentatonic" />
```

`mode` can be `major`, `natural-minor`, `harmonic-minor`, `melodic-minor`, `major-pentatonic`, `minor-pentatonic`, `shang`, `jue`, `zhi`, `dominant-pentatonic`, `hirajoshi`, `in-sen`, `iwato`, or `kumoi`. Use `direction="down"` for a descending scale.

6. Clef: chords render on the bass clef by default, voiced in close position with the lowest note between D3 and C#4 (slash chords like `G/B` become inversions; audio matches); scales and `notes` render on the treble clef. Override with `clef="treble"` or `clef="bass"`, and use `octaveShift={n}` to adjust the octave of generated chords/scales:

```mdx
<PianoSheet client:only="react" chords={['C']} clef="treble" octaveShift={0} />
<PianoSheet client:only="react" scale="C" clef="bass" />
```

7. Keep whole notes and the existing `PianoSheet` component. Do not invent a second staff renderer. Do not write scale notes as a plain letter list.

## Supported symbols

`PianoSheet` accepts symbols parsed by `src/lib/music/theory.ts`, including `C`, `Cm`, `C7`, `Cmaj7`, `Cm7`, `C13`, `Cadd9`, `Csus4`, `C/E`, `Cdim7`, `Cm7b5`, `Caug`, `Ebmaj13(#11)`, and `Bb9sus`.

If a needed symbol is missing, extend the parser in `src/lib/music/theory.ts` first, then use it in the post.
