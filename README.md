# troiano.dev

A static site. No build step: serve the folder (`python3 -m http.server`) and open `/`.

## Layout

- `index.html` — a single-screen gallery. Swipe across the artwork or use ←/→ to switch studies. In the picker, ↑/↓ highlight a study, Enter selects it, and Escape cancels. `#id` deep-links to a selection. Without JavaScript, a list of study links replaces the gallery.
- `studies.js` — **the list of studies.** Add, reorder, or show/hide one here (`listed: true|false`).
  Unlisted studies are still served at their own URL; unlisting is not a `noindex` directive or access control.
- `civic-center-canvas/` — `mountCivicCenterCanvas(el)` fills any positioned element and returns a cleanup function.
  Palette lives in the CSS custom properties in `civic-center-canvas.css`.
- `stoneware/` — the mug prints.
  - `stoneware-print.js` turns `stoneware-mug.svg` into the dot print (plate + glints).
  - `stoneware-study.js` animates the mug print. The dot study includes a caption and motion controls; the vapor study shows only the artwork.
  - `steam-*.js` export steam factories: `({ x, y, random }) => draw(ctx, seconds)`. Each is independent, so you
    can put any steam over any print.
  - Each study page (`stoneware.html`, `stoneware-nefos.html`) is a few lines that put those pieces together.
  - `index.html` + `mug-scene.svg` is the early static form study.

## Common changes

- **Publish, reorder or hide a study:** edit `studies.js`, then run `node scripts/sync-studies.mjs` and commit the changed files together. The script writes the HTML study links and `sitemap.xml`; don't edit either list by hand. `indexLabel` overrides the menu label in the HTML index, and `summary` adds an optional caption.
  No packages to install. Use Node 20.19 or a current LTS for this command; serving the site still needs no build. `node scripts/sync-studies.mjs --check` reports stale files without writing.
  Both modes print an optional Google submission reminder on success; neither contacts Google.
- **New mug study:** copy `stoneware-nefos.html` for artwork only, or `stoneware.html` for a caption and controls. Choose the steam factory and update the study ID, title, description, artwork description and canonical URL before registering it in `studies.js`.
- **New steam:** add `stoneware/steam-<name>.js` exporting a factory with the signature above.

## Deployment

Run `node scripts/sync-studies.mjs --check`, then commit the changes you want to publish and push to `origin/main`. GitHub Pages publishes [troiano.dev](https://troiano.dev/) automatically; no local build or manual upload is needed. Check the [Pages deployment runs](https://github.com/cjtroiano/troiano.dev/actions/workflows/pages/pages-build-deployment) for the pushed commit.

## Publishing an indexable page

- Give it a stable standalone URL, a distinct `<title>` and meta description, one descriptive `<h1>`, and enough plain HTML to explain the work without running its animation.
- Set an absolute `rel="canonical"` to the standalone URL on `https://troiano.dev`. The sitemap contains `/` and each listed study's `src`, never switcher fragments like `/#vapor-study`.
- After publishing, check that the URL serves the intended page with HTTP 200 and is usable with JavaScript off.

### Optional: tell Google about the sitemap

`robots.txt` already advertises `https://troiano.dev/sitemap.xml`. Nothing needs submitting on ordinary releases. If you want Google's reporting, submit the live URL once via [Search Console](https://search.google.com/search-console/sitemaps) or its [API](https://developers.google.com/webmaster-tools/v1/sitemaps/submit).

For the API, use an OAuth access token with the `https://www.googleapis.com/auth/webmasters` scope from an owner of the verified `sc-domain:troiano.dev` property. Keep the token outside the repo:

```sh
curl --fail --silent --show-error --request PUT \
  --header "Authorization: Bearer ${GSC_ACCESS_TOKEN:?Set an authorized access token}" \
  'https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Atroiano.dev/sitemaps/https%3A%2F%2Ftroiano.dev%2Fsitemap.xml'
```
