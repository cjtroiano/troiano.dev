# troiano.dev

A static site. No build step: serve the folder (`python3 -m http.server`) and open `/`.

## Layout

- `index.html` — full-screen switcher. Loads each study in an iframe; ←/→ or the menu change study, `#id` deep-links.
- `studies.js` — **the list of studies.** Add, reorder, or show/hide one here (`listed: true|false`).
  Unlisted studies are still served at their own URL; they just aren't in the switcher or footer links.
- `civic-center-canvas/` — `mountCivicCenterCanvas(el)` fills any positioned element and returns a cleanup function.
  Palette lives in the CSS custom properties in `civic-center-canvas.css`.
- `stoneware/` — the mug prints.
  - `stoneware-print.js` turns `stoneware-mug.svg` into the dot print (plate + glints).
  - `stoneware-study.js` exports `mountStudy({ id, number, label, title, createSteam, inspiration?, root? })`.
  - `steam-*.js` export steam factories: `({ x, y, random }) => draw(ctx, seconds)`. Each is independent, so you
    can put any steam over any print.
  - Each study page (`stoneware.html`, `stoneware-nefos.html`) is a few lines that put those pieces together.
  - `index.html` + `mug-scene.svg` is the early static form study.

## Common changes

- **Show/hide a study:** flip `listed` in `studies.js` (and update the `<noscript>` list in `index.html`).
- **New mug study:** copy `stoneware-nefos.html`, swap the steam import, give it a new `id`, add it to `studies.js`.
- **New steam:** add `stoneware/steam-<name>.js` exporting a factory with the signature above.
