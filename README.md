# Piano

Minimal Astro site for Bobby Yeung’s piano practice blog (`piano.bobbyyeung.com`).

Static output only — intended for a later S3 + CloudFront deploy (e.g. via SST). No DNS or hosting config is included yet. There are no articles in this scaffold.

## Commands

| Command           | Action                                      |
| :---------------- | :------------------------------------------ |
| `npm install`     | Install dependencies                        |
| `npm run dev`     | Start local dev server at `localhost:4321`  |
| `npm run build`   | Build the static site to `./dist/`          |
| `npm run preview` | Preview the production build locally        |

## Structure

```text
/
├── public/
├── src/
│   ├── layouts/
│   │   └── BaseLayout.astro
│   └── pages/
│       └── index.astro
└── package.json
```
