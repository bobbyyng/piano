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
import PianoSheet from '../../components/PianoSheet';
```

3. Render the chord on a staff:

```mdx
<PianoSheet client:only="react" chords={['C']} />
```

4. Several chords can share one staff:

```mdx
<PianoSheet client:only="react" chords={['C', 'Am', 'G7', 'C']} />
```

5. Keep whole notes, treble clef, and the existing `PianoSheet` component. Do not invent a second staff renderer.

## Supported symbols

`PianoSheet` accepts symbols parsed by `src/lib/chords.ts`, including `C`, `Cm`, `C7`, `Cmaj7`, `Cm7`, `C13`, `Cadd9`, `Csus4`, `C/E`, `Cdim7`, `Cm7b5`, `Caug`, `Ebmaj13(#11)`, and `Bb9sus`.

If a needed symbol is missing, extend the parser in `src/lib/chords.ts` first, then use it in the post.
