// Steam factory for mountStudy: ({ x, y, random }) => draw(ctx, seconds).
// A folding sheet of vapor rendered as optical density, after vorillaz.com/lab/nefos.

// A small periodic lattice gives nearby samples the same smoothly changing wind.
function makeWind(random) {
  const side = 32, mask = side - 1;
  const value = Float32Array.from({ length: side * side }, () => 2 * random() - 1);
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const dx = x - ix, dy = y - iy;
    const u = dx * dx * (3 - 2 * dx), v = dy * dy * (3 - 2 * dy);
    const left = ix & mask, right = (ix + 1) & mask;
    const top = (iy & mask) * side, bottom = ((iy + 1) & mask) * side;
    const a = value[top + left] + u * (value[top + right] - value[top + left]);
    const b = value[bottom + left] + u * (value[bottom + right] - value[bottom + left]);
    return a + v * (b - a);
  };
}

export function createVapor({ x, y, random }) {
  // Accumulate optical density only in the steam's footprint, not in the full mug canvas.
  const tile = document.createElement('canvas');
  tile.width = 208; tile.height = 216;
  const { width, height } = tile;
  const originX = 94, originY = height - 4;
  const left = Math.round(x - originX), top = Math.round(y - originY);
  const ctx = tile.getContext('2d');
  const frame = ctx.createImageData(width, height);
  const pixels = new Uint32Array(frame.data.buffer);
  const density = new Float32Array(width * height);
  const wind = makeWind(random);

  // Low-density veils are cool grey; superimposed folds approach silver-white.
  const ramp = new Uint8ClampedArray(512 * 4);
  for (let i = 0; i < 512; i++) {
    const glow = 1 - Math.exp(-i / 94);
    ramp[4 * i] = 158 + 81 * glow;
    ramp[4 * i + 1] = 163 + 77 * glow;
    ramp[4 * i + 2] = 184 + 60 * glow;
    ramp[4 * i + 3] = 250 * glow ** 1.12;
  }
  const ink = new Uint32Array(ramp.buffer);

  const columns = 112, rows = 192;
  const across = new Float32Array(columns), veil = new Float32Array(columns);
  for (let c = 0; c < columns; c++) {
    across[c] = (c + 0.5) * 2 / columns - 1;
    veil[c] = (1 - across[c] ** 2) ** 1.4;
  }
  let previous;

  return (target, time) => {
    const keep = previous === undefined ? 0 : Math.exp(-12 * (time - previous));
    previous = time;
    for (let i = 0; i < density.length; i++) density[i] *= keep;

    // Carry a sheet of points up through two skewed noise fields. The projected
    // sheet doubles back on itself; light comes from point overlap, not a painted spline.
    const rise = (time * 0.095) % 1;
    for (let r = 0; r < rows; r++) {
      const age = ((r + 0.5) / rows + rise) % 1;
      const swell = age * (2 - age);
      const radius = 7 + 38 * swell;
      const envelope = Math.min(1, age * 15) * (1 - age ** 2) ** 1.5;
      const mass = (1 - keep) * envelope * (0.19 + 0.74 * swell);
      const wave = age * 8.3 - time * 0.57;
      const center = originX + swell * (17 * Math.sin(wave * 0.85) + 12 * age);
      const lift = originY - 189 * age;
      const windY = 3.6 * age - time * 0.26;
      for (let c = 0; c < columns; c++) {
        const u = across[c];
        const wx = wind(u * 1.45 + age * 0.8 + 8.3, windY - u * 0.45 + 9.1);
        const wy = wind(u * 1.2 - age * 0.65 + 21.7, windY + u * 0.5 + 17.4);
        const fold = 3.9 * u + wave + 1.45 * wx;
        const px = center + radius * (0.72 * u + 0.56 * wx + 0.61 * Math.sin(fold));
        const py = lift + swell * (19 * wy + 9.5 * Math.cos(fold));
        const ix = Math.floor(px), iy = Math.floor(py);
        if (ix < 0 || ix >= width - 1 || iy < 0 || iy >= height - 1) continue;
        const dx = px - ix, dy = py - iy, i = iy * width + ix;
        const point = mass * veil[c];
        // Subpixel deposition lets a thin crease travel without flickering on pixel boundaries.
        const upper = point * (1 - dy), lower = point * dy;
        density[i] += upper * (1 - dx);
        density[i + 1] += upper * dx;
        density[i + width] += lower * (1 - dx);
        density[i + width + 1] += lower * dx;
      }
    }
    for (let i = 0; i < pixels.length; i++) pixels[i] = ink[Math.min(511, (density[i] * 45) | 0)];
    ctx.putImageData(frame, 0, 0);
    target.drawImage(tile, left, top);
  };
}
