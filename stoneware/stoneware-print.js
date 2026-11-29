// Fixed seeds keep ceramic grains attached to the surface and each steam study repeatable.
export function randomFrom(seed) {
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
}

function scratch(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', { willReadFrequently: true });
}

// Sample actual SVG lighting and silhouettes once. The static SVG stays usable on its own.
async function rasterLayer(scene, ids, width, height) {
  const svg = scene.cloneNode(false);
  svg.removeAttribute('style');
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  svg.append(scene.querySelector('defs').cloneNode(true));
  for (const id of ids) svg.append(scene.querySelector(`#${id}`).cloneNode(true));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const layer = scratch(width, height);
    layer.drawImage(image, 0, 0);
    return layer;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const black = [9, 9, 13];
const pearl = [226, 237, 242], cyan = [78, 218, 231], iris = [139, 131, 229];
const violet = [176, 101, 224], plum = [101, 59, 142], umber = [170, 121, 88], gold = [237, 196, 145];
const deskInk = [62, 48, 78], deskLight = [112, 93, 135];
const clamp = n => Math.min(1, Math.max(0, n));

function etch(plate, mug, desk) {
  const { width, height } = plate;
  const clay = mug.getImageData(0, 0, width, height).data;
  const wood = desk.getImageData(0, 0, width, height).data;
  const mist = scratch(width, height);
  mist.filter = 'blur(9px)';
  mist.drawImage(mug.canvas, 0, 0);
  const halo = mist.getImageData(0, 0, width, height).data;
  const ctx = plate.getContext('2d', { alpha: false });
  const frame = ctx.createImageData(width, height);
  const pixels = frame.data;
  const random = randomFrom(0x6b2479d1);
  const glints = [];
  const row = width * 4;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const coverage = clay[i + 3] / 255;
      let ink = black;
      if (coverage > 0) {
        // The alpha silhouette is clear of the image boundaries. Neighbor samples pick up
        // grazing light on the handle, the lip and the fine throwing rings, not just the fill.
        const light = (clay[i] + 2 * clay[i + 1] + clay[i + 2]) / 1020;
        const tone = clamp((light - 0.29) / 0.65);
        const edge = 1 - Math.min(clay[i - 8 + 3], clay[i + 8 + 3], clay[i - 2 * row + 3], clay[i + 2 * row + 3]) / 255;
        const relief = (clay[i + 1] - 0.5 * (clay[i - 2 * row + 1] + clay[i + 2 * row + 1])) / 255;
        const warm = clay[i] - clay[i + 2] > 25 && light > 0.24;
        const rake = clamp(1 - Math.abs(x - 357 - (y - 220) * 0.13) / 150);
        const density = coverage * (0.012 + (0.31 + 0.52 * rake) * tone ** 2.4
          + 0.48 * edge + 2.2 * relief + (warm ? 0.17 + 0.6 * tone : 0));
        if (random() < density) {
          const r = random();
          if (warm) ink = r < 0.58 ? gold : r < 0.87 ? umber : pearl;
          else if (r < 0.04 + tone * 0.16 + edge * 0.17) ink = pearl;
          else if (r < 0.19 + rake * 0.41 + edge * 0.16) ink = cyan;
          else if (r < 0.45 + rake * 0.28) ink = iris;
          else ink = r < 0.86 ? violet : plum;
        } else if (tone > 0.25 && random() < 0.046 * coverage) {
          glints.push({ x, y, across: x + (y - 240) * 0.17, power: 0.35 + tone * 0.65 });
        }
      } else if (random() < (halo[i + 3] / 255) * 0.46) {
        const r = random();
        ink = r < 0.17 ? pearl : r < 0.35 ? cyan : r < 0.67 ? violet : plum;
      } else if (wood[i + 3]) {
        const dx = (x - 488) / 350;
        const fade = Math.max(0, 1 - dx * dx);
        const light = Math.max(0, (wood[i] - 10) / 43);
        if (random() < light * light * fade * fade * 0.27 * wood[i + 3] / 255) {
          ink = random() < 0.12 ? deskLight : deskInk;
        }
      }
      pixels[i] = ink[0]; pixels[i + 1] = ink[1]; pixels[i + 2] = ink[2]; pixels[i + 3] = 255;
    }
  }
  ctx.putImageData(frame, 0, 0);
  return glints;
}

export async function preparePrint(plate, sourceUrl) {
  const response = await fetch(sourceUrl);
  if (!response.ok) throw new Error(`SVG request failed: ${response.status}`);
  const scene = new DOMParser().parseFromString(await response.text(), 'image/svg+xml').documentElement;
  const mouth = scene.querySelector('#mouth');
  const { width, height } = plate;
  const [mug, desk] = await Promise.all([
    rasterLayer(scene, ['mug'], width, height), rasterLayer(scene, ['desk', 'cast-shadow'], width, height),
  ]);
  return { glints: etch(plate, mug, desk), x: mouth.cx.baseVal.value, y: mouth.cy.baseVal.value + 5 };
}

export function drawGlints(ctx, glints, elapsed) {
  const sweep = 500 + 142 * Math.sin(elapsed * 0.33);
  ctx.fillStyle = '#d7e8ff';
  for (const p of glints) {
    const light = 1 - Math.abs(p.across - sweep) / 38;
    if (light <= 0) continue;
    ctx.globalAlpha = light * light * p.power * 0.86;
    ctx.fillRect(p.x, p.y, 1, 1);
  }
  ctx.globalAlpha = 1;
}
