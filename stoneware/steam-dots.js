// Steam factory for mountStudy: ({ x, y, random }) => draw(ctx, seconds).
// A curling plume of single-pixel dots in the print's cyan, violet and pearl inks.
export function createDotSteam({ x: outletX, y: outletY, random }) {
  const steam = Array.from({ length: 1800 }, () => ({
    age: random(), speed: 0.095 + 0.052 * random(),
    spread: random() + random() + random() - 1.5,
    phase: random() * Math.PI * 2, lift: 143 + 22 * random(),
    shine: 0.28 + 0.72 * random(), size: random() < 0.07 ? 1.6 : 1,
  }));
  const vaporInks = ['#abe1e8', '#b092e3', '#e2ddeb'];

  return (ctx, elapsed) => {
    // Each wisp starts just inside the mouth, curls as it rises, then fades before recycling.
    for (let lane = 0; lane < 3; lane++) {
      ctx.fillStyle = vaporInks[lane];
      for (let i = lane; i < steam.length; i += 3) {
        const p = steam[i];
        const age = (p.age + elapsed * p.speed) % 1;
        const wave = Math.sin(age * 10 - elapsed * 0.57 + lane * 0.95);
        const curl = Math.sin(age * 17 - elapsed * 0.36 + p.phase);
        const x = outletX + (lane - 1) * 15 * (1 - age) + (4 + 19 * age) * wave
          + age * age * 20 + p.spread * (3 + 15 * age) + curl * (1 + age * 3);
        const y = outletY - age * p.lift;
        ctx.globalAlpha = Math.min(1, age * 13) * (1 - age) ** 0.8 * p.shine;
        ctx.fillRect(Math.round(x), Math.round(y), p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
  };
}
