# AnyRace // Pixel City — Website

Static, dependency-free landing page for **AnyRace**, styled like the in-game arcade menu.
Everything (logo, top-down car "gif", border race track, skyline, map thumbnails, coffee cup)
is drawn as real low-res pixel art on `<canvas>`, so there are no image assets to manage.

## Structure

| File | Purpose |
| --- | --- |
| `index.html` | Layout: hero + 2×2 grid (Info, Release/Git, Changelog, Buy me a coffee / Feedback) |
| `style.css` | Game palette (amber / cyan / red / green), pixel panels, buttons, scanlines |
| `config.js` | **Edit me**: version, links (play, repo, releases, coffee), changelog entries |
| `main.js` | Canvas animations, SFX toggle, copy button, feedback → GitHub issue |
| `assets/favicon.svg` | Pixel car favicon |

## Run locally

Just open `index.html`, or serve the folder:

```bash
npx serve .
# or
python -m http.server 8080
```

## Deploy

Any static host works (GitHub Pages, Netlify, Vercel, Cloudflare Pages) — upload the folder as-is.

## TODO

- Set `coffeeUrl` in `config.js` to your Buy Me a Coffee / Ko-fi page.
- Set `playUrl` to the hosted web build of the game.
