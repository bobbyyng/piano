# Piano

Minimal Astro site for Bobby Yeung’s piano practice blog (`piano.bobbyyeung.com`).

## Commands

| Command           | Action                                      |
| :---------------- | :------------------------------------------ |
| `npm install`     | Install dependencies                        |
| `npm run dev`     | Start local dev server at `localhost:4321`  |
| `npm run build`   | Build the site to `./dist/`                 |
| `npm run preview` | Preview the production build locally        |

## Writing a post

Add an MDX file under `src/content/blog/`. The filename becomes the URL slug.

When a post shows chord tones, use `PianoSheet` instead of writing letter lists such as `C = C E G`.

```mdx
---
title: Post title
description: One-line summary.
pubDate: 2026-12-20
---

import PianoSheet from '@/components/piano/PianoSheet';

Write the article in MDX.

<PianoSheet client:only="react" chords={['C']} />
```

The homepage lists every post. A file named `modern-chord-symbols.mdx` is published at `/blog/modern-chord-symbols`.

## Structure

```text
/
├── public/
│   ├── models/            # 3D piano GLB
│   └── piano/             # Sample MP3s and attribution
├── src/
│   ├── components/
│   │   ├── blog/
│   │   ├── layout/
│   │   └── piano/
│   ├── content/
│   │   └── blog/          # MDX posts
│   ├── content.config.ts
│   ├── layouts/
│   ├── lib/
│   │   └── music/
│   ├── pages/
│   │   ├── index.astro
│   │   └── piano.astro
│   └── styles/
└── package.json
```
