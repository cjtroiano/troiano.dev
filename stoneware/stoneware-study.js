import { drawGlints, preparePrint, randomFrom } from './stoneware-print.js';
import { listedStudies } from '../studies.js';

function playFrames(button, draw) {
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  let playing = !preference.matches;
  let elapsed = 0, previous = null, request = 0;

  function tick(now) {
    if (previous === null) previous = now;
    const delta = now - previous;
    if (delta >= 1000 / 30) {
      elapsed += Math.min(delta, 100) / 1000;
      previous = now;
      draw(elapsed);
    }
    request = requestAnimationFrame(tick);
  }
  function sync() {
    button.textContent = playing ? 'Pause motion' : 'Play motion';
    cancelAnimationFrame(request);
    previous = null;
    request = playing && !document.hidden ? requestAnimationFrame(tick) : 0;
  }
  button.addEventListener('click', () => { playing = !playing; sync(); });
  preference.addEventListener('change', () => { playing = !preference.matches; sync(); });
  document.addEventListener('visibilitychange', sync);
  draw(elapsed);
  sync();
}

function studyLink(href, label, target) {
  const link = document.createElement('a');
  link.href = href;
  link.textContent = label;
  if (target) link.target = target;
  return link;
}

/**
 * Turns a <main> holding <figure><img src="scene.svg"></figure> into an animated dot print.
 *
 *   id           this study's id in studies.js; links to every other listed study are added
 *   number, label, title   the footer caption
 *   inspiration  optional { href, label } credited under the title
 *   createSteam  ({ x, y, random }) => draw(ctx, seconds), e.g. from steam-dots.js or steam-vapor.js
 *   root         the <main> to mount into (defaults to the page's)
 */
export async function mountStudy({
  id, number, label, title, inspiration, createSteam, root: main = document.querySelector('main'),
}) {
  const figure = main.querySelector('figure');
  const source = figure.querySelector('img');
  const footer = document.createElement('footer');
  footer.innerHTML = `<div><p class="plate"><b></b> / <span></span></p><h1></h1>
    <p id="notice" role="status" hidden></p></div>
    <nav aria-label="Study controls"><button id="toggle" type="button" hidden>Pause motion</button></nav>`;
  footer.querySelector('.plate b').textContent = number;
  footer.querySelector('.plate span').textContent = label;
  footer.querySelector('h1').textContent = title;
  if (inspiration) {
    const credit = document.createElement('p');
    credit.className = 'credit';
    credit.append('Steam after ', studyLink(inspiration.href, inspiration.label));
    footer.querySelector('h1').after(credit);
  }
  // Other studies open in the switcher (top window), so they work alone or inside its iframe.
  footer.querySelector('nav').append(
    ...listedStudies.filter(study => study.id !== id)
      .map(study => studyLink(study.switcherUrl, study.label, '_top')),
    studyLink(source.src, 'Original SVG ↗'),
  );
  main.append(footer);

  function addCanvas(id) {
    const canvas = document.createElement('canvas');
    canvas.id = id;
    canvas.width = Number(source.getAttribute('width'));
    canvas.height = Number(source.getAttribute('height'));
    canvas.setAttribute('aria-hidden', 'true');
    figure.append(canvas);
    return canvas;
  }
  const plate = addCanvas('print'), motion = addCanvas('motion');
  const toggle = footer.querySelector('#toggle');
  try {
    const { glints, x, y } = await preparePrint(plate, source.src);
    const drawSteam = createSteam({ x, y, random: randomFrom(0x3c8fa012) });
    const ctx = motion.getContext('2d');
    playFrames(toggle, seconds => {
      ctx.clearRect(0, 0, motion.width, motion.height);
      drawGlints(ctx, glints, seconds);
      drawSteam(ctx, seconds);
    });
    toggle.hidden = false;
    // stoneware.css fades the print and footer in from black on this class.
    main.classList.add('is-drawn');
  } catch (error) {
    console.error('Stoneware study:', error);
    // Only now does the SVG show: it's the fallback, not a preview (a hard cut to dots read as a flash).
    main.classList.add('is-fallback');
    const notice = footer.querySelector('#notice');
    notice.textContent = 'Canvas unavailable. Showing the original SVG.';
    notice.hidden = false;
  }
}
