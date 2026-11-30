// Study registry for the switcher, footer links, static homepage index and sitemap.
// After changing the registry, run: node scripts/sync-studies.mjs
//
//   listed: true  → appears in the switcher (index.html) and in other studies' footer links.
//   listed: false → still built and reachable at its own URL, just not advertised.
//
// The first listed study is the switcher's default. `src` is relative to this file.
export const studies = [
  {
    id: 'civic-center', label: 'Civic Center', src: './civic-center-canvas/', listed: true,
    indexLabel: 'Marin County Civic Center', summary: 'moving dots trace the dome and roofline.',
  },
  {
    id: 'vapor-study', label: 'Convection — vapor study', src: './stoneware/stoneware-nefos.html', listed: true,
    indexLabel: 'Convection', summary: 'silver vapor folds above a stoneware mug.',
  },
  { id: 'dot-study', label: 'Stoneware — dot study', src: './stoneware/stoneware.html', listed: false },
  { id: 'diner-mug', label: 'Diner mug — form & light', src: './stoneware/', listed: false },
].map((study) => ({
  ...study,
  // Absolute URLs, so any page can link to a study (or to its place in the switcher) without path math.
  url: new URL(study.src, import.meta.url).href,
  switcherUrl: new URL(`./#${study.id}`, import.meta.url).href,
}));

export const listedStudies = studies.filter((study) => study.listed);

export const studyById = (id) => studies.find((study) => study.id === id);
