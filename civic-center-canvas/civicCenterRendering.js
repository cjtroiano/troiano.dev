/**
 * How `CivicCenterCanvas` paints (pure math): how far every cell is from the drawing's lines,
 * the dithered halo around them, the stippled hills and the particles that drift along lines.
 *
 * Inspired by the stippled poster on stencil.so, recast for a light page: the halo lives on a
 * grid of square cells (CELL_SIZE canvas pixels each). Every cell rolls a seeded die against
 * bands that fade with distance from the lines (tight stroke-colored stipple, a softer glow)
 * or from a ridgeline (the hills), then a sparse warm haze. The lines themselves are painted per
 * pixel on top, so the drawing stays crisp, and every pixel gets a little grain.
 *
 * Two kinds of line: the logo's, with the full halo, and the roofline extension added beside
 * it, lighter and with only a faint, tight glow, so the logo stays in front.
 */
import { DISTANT_RIDGE_STIPPLE, DOME_ARC, domeArcPoint, ROOFLINE_DOT_SLOTS, ROOFLINE_DOT_WAITING_SLOT, distantRidgeY, FAR_RIDGE_STIPPLE, farRidgeY, hillBehindDensity, nearHillDensity, nearRidgeY, ROOFLINE_Y, } from './civicCenterDrawing.js';
export const CELL_SIZE = 2;
/** Ink alpha (0–255) at or above which a cell counts as ink for distances. */
const INK_THRESHOLD = 128;
/** Halo falloffs, in art pixels so the look holds at every size. */
const TIGHT_HALO_FALLOFF = 3.5;
const GLOW_HALO_FALLOFF = 40;
const GLOW_HALO_RAMP = 4;
const GLOW_HALO_PEAK = 0.7;
const HAZE_HALO_FALLOFF = 150;
const HAZE_HALO_RAMP = 16;
const HAZE_HALO_PEAK = 0.22;
const EXTENSION_GLOW_FALLOFF = 5;
const EXTENSION_GLOW_PEAK = 0.4;
/** How far the lines and each stipple color go from the page color toward their source color. */
const INK_MIX = 0.85;
const EXTENSION_INK_MIX = 0.5;
const TIGHT_STIPPLE_MIX = 0.55;
const GLOW_MIX = 0.2;
const HAZE_MIX = 0.35;
/** Near hills use haze ink; distant ridges use progressively fainter stroke ink. */
const NEAR_HILL_MIX = 0.8;
const FAR_HILL_MIX = 0.32;
const DISTANT_HILL_MIX = 0.2;
/** Grain amplitude in 0–255 channel steps (± half of it). */
const GRAIN_AMPLITUDE = 6;
const HALO_SEED = 0x83a5_6d12;
const GRAIN_SEED = 0x9e37_79b9;
const SPAWN_SEED = 0x2545_f491;
/** Parses `#RRGGBB` (the only form tokens.css uses); anything else is null. */
export function parseHexColor(colorText) {
    const hexMatch = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(colorText.trim());
    if (!hexMatch) {
        return null;
    }
    return {
        red: Number.parseInt(hexMatch[1], 16),
        green: Number.parseInt(hexMatch[2], 16),
        blue: Number.parseInt(hexMatch[3], 16),
    };
}
/** The color the logo's lines (and its roofline dots) are painted in. */
export function logoInkColor(palette) {
    return mixColors(palette.ground, palette.stroke, INK_MIX);
}
export function mixColors(fromColor, toColor, amount) {
    return {
        red: fromColor.red + (toColor.red - fromColor.red) * amount,
        green: fromColor.green + (toColor.green - fromColor.green) * amount,
        blue: fromColor.blue + (toColor.blue - fromColor.blue) * amount,
    };
}
/** Integer hash (lowbias32), so the stipple is the same on every render of a given size. */
export function hashUint32(value) {
    let hashed = value >>> 0;
    hashed = Math.imul(hashed ^ (hashed >>> 16), 0x7feb_352d);
    hashed = Math.imul(hashed ^ (hashed >>> 15), 0x846c_a68b);
    return (hashed ^ (hashed >>> 16)) >>> 0;
}
/** A repeatable pseudo-random number in [0, 1) for a given seed. */
export function seededUnit(seed) {
    return (hashUint32(seed) >>> 8) / 16_777_216;
}
/**
 * The strongest ink alpha inside each cell. Strongest, not average, so a hairline thinner than
 * a cell (the top of the spire) still counts as ink.
 */
export function maxInkPerCell(pixelInkAlpha, pixelWidth, pixelHeight) {
    const gridWidth = Math.ceil(pixelWidth / CELL_SIZE);
    const gridHeight = Math.ceil(pixelHeight / CELL_SIZE);
    const cellInkAlpha = new Uint8Array(gridWidth * gridHeight);
    for (let pixelRow = 0; pixelRow < pixelHeight; pixelRow++) {
        const rowCellOffset = Math.floor(pixelRow / CELL_SIZE) * gridWidth;
        for (let pixelColumn = 0; pixelColumn < pixelWidth; pixelColumn++) {
            const cellIndex = rowCellOffset + Math.floor(pixelColumn / CELL_SIZE);
            const inkAlpha = pixelInkAlpha[pixelRow * pixelWidth + pixelColumn];
            if (inkAlpha > cellInkAlpha[cellIndex]) {
                cellInkAlpha[cellIndex] = inkAlpha;
            }
        }
    }
    return cellInkAlpha;
}
/**
 * Distance from every cell to the nearest ink cell, in cells (8-neighbor chamfer, 1 and √2):
 * close to Euclidean and linear in the grid size. Infinity everywhere when there is no ink.
 */
export function computeDistanceField(cellInkAlpha, gridWidth, gridHeight) {
    const distanceField = new Float32Array(gridWidth * gridHeight);
    for (let cellIndex = 0; cellIndex < distanceField.length; cellIndex++) {
        distanceField[cellIndex] = cellInkAlpha[cellIndex] >= INK_THRESHOLD ? 0 : Infinity;
    }
    // Forward pass: carry distances from the neighbors above and to the left.
    for (let row = 0; row < gridHeight; row++) {
        for (let column = 0; column < gridWidth; column++) {
            const cellIndex = row * gridWidth + column;
            let distance = distanceField[cellIndex];
            if (column > 0) {
                distance = Math.min(distance, distanceField[cellIndex - 1] + 1);
            }
            if (row > 0) {
                const aboveIndex = cellIndex - gridWidth;
                distance = Math.min(distance, distanceField[aboveIndex] + 1);
                if (column > 0) {
                    distance = Math.min(distance, distanceField[aboveIndex - 1] + Math.SQRT2);
                }
                if (column < gridWidth - 1) {
                    distance = Math.min(distance, distanceField[aboveIndex + 1] + Math.SQRT2);
                }
            }
            distanceField[cellIndex] = distance;
        }
    }
    // Backward pass: the same from below and to the right.
    for (let row = gridHeight - 1; row >= 0; row--) {
        for (let column = gridWidth - 1; column >= 0; column--) {
            const cellIndex = row * gridWidth + column;
            let distance = distanceField[cellIndex];
            if (column < gridWidth - 1) {
                distance = Math.min(distance, distanceField[cellIndex + 1] + 1);
            }
            if (row < gridHeight - 1) {
                const belowIndex = cellIndex + gridWidth;
                distance = Math.min(distance, distanceField[belowIndex] + 1);
                if (column < gridWidth - 1) {
                    distance = Math.min(distance, distanceField[belowIndex + 1] + Math.SQRT2);
                }
                if (column > 0) {
                    distance = Math.min(distance, distanceField[belowIndex - 1] + Math.SQRT2);
                }
            }
            distanceField[cellIndex] = distance;
        }
    }
    return distanceField;
}
/** Writes the still layer (halos, lines, grain) as opaque RGBA into `pixels`. */
export function renderStipple(stippleInput, pixels) {
    const { logoInk, extensionInk, gridWidth, gridHeight, placement, palette } = stippleInput;
    const { pixelWidth, pixelHeight } = stippleInput;
    const tightStippleColor = mixColors(palette.ground, palette.stroke, TIGHT_STIPPLE_MIX);
    const glowColor = mixColors(palette.ground, palette.stroke, GLOW_MIX);
    const nearHillColor = mixColors(palette.ground, palette.haze, NEAR_HILL_MIX);
    const farHillColor = mixColors(palette.ground, palette.stroke, FAR_HILL_MIX);
    const distantHillColor = mixColors(palette.ground, palette.stroke, DISTANT_HILL_MIX);
    const hazeColor = mixColors(palette.ground, palette.haze, HAZE_MIX);
    const inkColor = logoInkColor(palette);
    const extensionInkColor = mixColors(palette.ground, palette.stroke, EXTENSION_INK_MIX);
    // The ridgelines depend only on the column, so work them out once per column.
    const nearRidgeByColumn = new Float32Array(gridWidth);
    const farRidgeByColumn = new Float32Array(gridWidth);
    const distantRidgeByColumn = new Float32Array(gridWidth);
    for (let column = 0; column < gridWidth; column++) {
        const artX = (column + 0.5 - placement.left) / placement.scale;
        nearRidgeByColumn[column] = nearRidgeY(artX);
        farRidgeByColumn[column] = farRidgeY(artX);
        distantRidgeByColumn[column] = distantRidgeY(artX);
    }
    // One color per cell; -1 marks plain ground.
    const cellColors = new Float32Array(gridWidth * gridHeight * 3).fill(-1);
    for (let cellIndex = 0; cellIndex < gridWidth * gridHeight; cellIndex++) {
        const column = cellIndex % gridWidth;
        const artY = (Math.floor(cellIndex / gridWidth) + 0.5 - placement.top) / placement.scale;
        const nearHill = nearHillDensity(artY, nearRidgeByColumn[column]);
        const farRidgeArtY = farRidgeByColumn[column];
        const farHill = hillBehindDensity(artY, nearRidgeByColumn[column], farRidgeArtY, FAR_RIDGE_STIPPLE);
        const distantHill = hillBehindDensity(artY, farRidgeArtY, distantRidgeByColumn[column], DISTANT_RIDGE_STIPPLE);
        const artDistance = logoInk.distanceField[cellIndex] / placement.scale;
        const extensionArtDistance = extensionInk.distanceField[cellIndex] / placement.scale;
        const tightDensity = Math.exp(-artDistance / TIGHT_HALO_FALLOFF);
        const glowDensity = Math.exp(-artDistance / GLOW_HALO_FALLOFF) *
            Math.min(1, artDistance / GLOW_HALO_RAMP) *
            GLOW_HALO_PEAK;
        const extensionGlowDensity = Math.exp(-extensionArtDistance / EXTENSION_GLOW_FALLOFF) * EXTENSION_GLOW_PEAK;
        const hazeDensity = Math.exp(-artDistance / HAZE_HALO_FALLOFF) *
            Math.min(1, artDistance / HAZE_HALO_RAMP) *
            HAZE_HALO_PEAK;
        // Bands in priority order: the first whose running total passes the roll colors the cell.
        const roll = seededUnit(cellIndex ^ HALO_SEED);
        let bandTotal = tightDensity;
        let cellColor = null;
        if (roll < bandTotal) {
            cellColor = tightStippleColor;
        }
        else if (roll < (bandTotal += glowDensity + extensionGlowDensity)) {
            cellColor = glowColor;
        }
        else if (roll < (bandTotal += nearHill)) {
            cellColor = nearHillColor;
        }
        else if (roll < (bandTotal += farHill)) {
            cellColor = farHillColor;
        }
        else if (roll < (bandTotal += distantHill)) {
            cellColor = distantHillColor;
        }
        else if (roll < bandTotal + hazeDensity) {
            cellColor = hazeColor;
        }
        if (cellColor) {
            cellColors[cellIndex * 3] = cellColor.red;
            cellColors[cellIndex * 3 + 1] = cellColor.green;
            cellColors[cellIndex * 3 + 2] = cellColor.blue;
        }
    }
    let pixelIndex = 0;
    for (let pixelRow = 0; pixelRow < pixelHeight; pixelRow++) {
        const rowCellOffset = Math.floor(pixelRow / CELL_SIZE) * gridWidth;
        for (let pixelColumn = 0; pixelColumn < pixelWidth; pixelColumn++, pixelIndex++) {
            const colorOffset = (rowCellOffset + Math.floor(pixelColumn / CELL_SIZE)) * 3;
            const hasCellColor = cellColors[colorOffset] >= 0;
            const haloRed = hasCellColor ? cellColors[colorOffset] : palette.ground.red;
            const haloGreen = hasCellColor ? cellColors[colorOffset + 1] : palette.ground.green;
            const haloBlue = hasCellColor ? cellColors[colorOffset + 2] : palette.ground.blue;
            // Extension ink over the halo, then logo ink over both.
            const extensionShare = extensionInk.pixelInkAlpha[pixelIndex] / 255;
            const extensionRed = haloRed + (extensionInkColor.red - haloRed) * extensionShare;
            const extensionGreen = haloGreen + (extensionInkColor.green - haloGreen) * extensionShare;
            const extensionBlue = haloBlue + (extensionInkColor.blue - haloBlue) * extensionShare;
            const logoShare = logoInk.pixelInkAlpha[pixelIndex] / 255;
            const grain = (seededUnit(pixelIndex ^ GRAIN_SEED) - 0.5) * GRAIN_AMPLITUDE;
            const byteOffset = pixelIndex * 4;
            pixels[byteOffset] = extensionRed + (inkColor.red - extensionRed) * logoShare + grain;
            pixels[byteOffset + 1] =
                extensionGreen + (inkColor.green - extensionGreen) * logoShare + grain;
            pixels[byteOffset + 2] = extensionBlue + (inkColor.blue - extensionBlue) * logoShare + grain;
            pixels[byteOffset + 3] = 255;
        }
    }
}
/** Distance to the nearer of two kinds of line, cell by cell (particles follow both). */
export function nearestDistanceField(firstDistanceField, secondDistanceField) {
    return firstDistanceField.map((distance, cellIndex) => Math.min(distance, secondDistanceField[cellIndex]));
}
/** Particles start between these distances from the lines (art pixels), mostly near them. */
const PARTICLE_SPAWN_MIN_DISTANCE = 1.5;
const PARTICLE_SPAWN_MAX_DISTANCE = 70;
const PARTICLE_SPAWN_FALLOFF = 22;
/** One particle per this many spawn cells, capped. */
const SPAWN_CELLS_PER_PARTICLE = 18;
const MAX_PARTICLE_COUNT = 1400;
/** Particle speed (art pixels per second) and lifetime (seconds) ranges. */
const PARTICLE_MIN_SPEED = 6;
const PARTICLE_MAX_SPEED = 22;
const PARTICLE_MIN_LIFETIME = 4;
const PARTICLE_MAX_LIFETIME = 10;
/** Share of a particle's life spent fading in, and again fading out. */
const PARTICLE_FADE_SHARE = 0.25;
/**
 * The distance field's gradient points away from the nearest line; turned a quarter it runs
 * along the line, so moving along it keeps a particle at the same distance from the drawing.
 */
export function buildParticleField(distanceField, gridWidth, gridHeight, artScale) {
    const flow = new Float32Array(gridWidth * gridHeight * 2);
    const spawnCellIndexes = [];
    for (let row = 1; row < gridHeight - 1; row++) {
        for (let column = 1; column < gridWidth - 1; column++) {
            const cellIndex = row * gridWidth + column;
            const gradientX = (distanceField[cellIndex + 1] - distanceField[cellIndex - 1]) / 2;
            const gradientY = (distanceField[cellIndex + gridWidth] - distanceField[cellIndex - gridWidth]) / 2;
            const gradientLength = Math.hypot(gradientX, gradientY);
            if (Number.isFinite(gradientLength) && gradientLength > 1e-3) {
                flow[cellIndex * 2] = -gradientY / gradientLength;
                flow[cellIndex * 2 + 1] = gradientX / gradientLength;
            }
            const artDistance = distanceField[cellIndex] / artScale;
            if (artDistance >= PARTICLE_SPAWN_MIN_DISTANCE &&
                artDistance <= PARTICLE_SPAWN_MAX_DISTANCE &&
                seededUnit(cellIndex ^ SPAWN_SEED) < Math.exp(-artDistance / PARTICLE_SPAWN_FALLOFF)) {
                spawnCellIndexes.push(cellIndex);
            }
        }
    }
    return { flow, spawnCells: Int32Array.from(spawnCellIndexes), gridWidth, gridHeight, artScale };
}
export function particleCountFor(particleField) {
    return Math.min(MAX_PARTICLE_COUNT, Math.round(particleField.spawnCells.length / SPAWN_CELLS_PER_PARTICLE));
}
/** Starts (or restarts) `particle` in a random spawn cell with a fresh speed and lifetime. */
export function respawnParticle(particle, particleField, randomUnit) {
    const { spawnCells, gridWidth, artScale } = particleField;
    const cellIndex = spawnCells[Math.floor(randomUnit() * spawnCells.length)];
    particle.x = (cellIndex % gridWidth) + randomUnit();
    particle.y = Math.floor(cellIndex / gridWidth) + randomUnit();
    particle.speed =
        (PARTICLE_MIN_SPEED + randomUnit() * (PARTICLE_MAX_SPEED - PARTICLE_MIN_SPEED)) * artScale;
    particle.lifetime =
        PARTICLE_MIN_LIFETIME + randomUnit() * (PARTICLE_MAX_LIFETIME - PARTICLE_MIN_LIFETIME);
    particle.age = 0;
    return particle;
}
/** Moves `particle` along the lines; restarts it once it ages out or strays off the grid. */
export function advanceParticle(particle, particleField, elapsedSeconds, randomUnit) {
    const { flow, gridWidth, gridHeight } = particleField;
    const column = Math.floor(particle.x);
    const row = Math.floor(particle.y);
    particle.age += elapsedSeconds;
    if (particle.age >= particle.lifetime ||
        column < 0 ||
        row < 0 ||
        column >= gridWidth ||
        row >= gridHeight) {
        respawnParticle(particle, particleField, randomUnit);
        return;
    }
    const cellIndex = row * gridWidth + column;
    particle.x += flow[cellIndex * 2] * particle.speed * elapsedSeconds;
    particle.y += flow[cellIndex * 2 + 1] * particle.speed * elapsedSeconds;
}
/** 0 → 1 → 0 over the particle's life, so particles fade in and out instead of popping. */
export function particleOpacity(particle) {
    const fadeSeconds = particle.lifetime * PARTICLE_FADE_SHARE;
    return Math.max(0, Math.min(1, particle.age / fadeSeconds, (particle.lifetime - particle.age) / fadeSeconds));
}
/**
 * The roofline dots' loop. While the five dots wait in line, a new one slides in along the
 * roofline from the right edge, slowing to a stop next in line, and the dot at the front
 * shrinks away into the end of the logo's solid line. Then the queue moves up one place.
 */
export const DOT_APPROACH_SECONDS = 3.6;
export const DOT_LEAVE_SECONDS = 0.75;
const DOT_ENTRY_FADE_SECONDS = 0.45;
const DOT_SHIFT_SECONDS = 1.4;
export const DOT_CYCLE_SECONDS = DOT_APPROACH_SECONDS + DOT_SHIFT_SECONDS;
const clampUnit = (value) => Math.min(1, Math.max(0, value));
const easeOutCubic = (progress) => 1 - (1 - progress) ** 3;
const easeInOutCubic = (progress) => progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
function dotBetween(fromSlot, toSlot, progress) {
    return {
        artX: fromSlot.artX + (toSlot.artX - fromSlot.artX) * progress,
        artY: ROOFLINE_Y,
        radius: fromSlot.radius + (toSlot.radius - fromSlot.radius) * progress,
        opacity: 1,
    };
}
/** Seconds into the current loop of the roofline dots (and the arc's turn, which keeps time with it). */
function dotCycleSecondsAt(elapsedSeconds) {
    return ((elapsedSeconds % DOT_CYCLE_SECONDS) + DOT_CYCLE_SECONDS) % DOT_CYCLE_SECONDS;
}
/** How far the front roofline dot is through leaving: 0 while it waits, 1 once it's gone. */
function frontDotLeaveProgress(cycleSeconds) {
    return clampUnit((cycleSeconds - (DOT_APPROACH_SECONDS - DOT_LEAVE_SECONDS)) / DOT_LEAVE_SECONDS);
}
/**
 * The roofline dots `elapsedSeconds` into the loop (it repeats every DOT_CYCLE_SECONDS). New
 * dots enter at `entryArtX`, the view's right edge. At 0 the five sit where the logo has them,
 * which is also how they stay with reduced motion.
 */
export function rooflineDotsAt(elapsedSeconds, entryArtX) {
    const cycleSeconds = dotCycleSecondsAt(elapsedSeconds);
    const waitingSlot = ROOFLINE_DOT_WAITING_SLOT;
    const queueSlots = [...ROOFLINE_DOT_SLOTS, waitingSlot];
    if (cycleSeconds >= DOT_APPROACH_SECONDS) {
        // Every dot moves up one place: the newcomer into the last slot, the second to the front.
        const shiftProgress = easeInOutCubic((cycleSeconds - DOT_APPROACH_SECONDS) / DOT_SHIFT_SECONDS);
        return queueSlots
            .slice(1)
            .map((slot, slotIndex) => dotBetween(slot, queueSlots[slotIndex], shiftProgress));
    }
    const frontShare = 1 - frontDotLeaveProgress(cycleSeconds);
    const waitingDots = ROOFLINE_DOT_SLOTS.map((slot, slotIndex) => slotIndex === 0
        ? {
            artX: slot.artX,
            artY: ROOFLINE_Y,
            radius: slot.radius * frontShare,
            opacity: frontShare,
        }
        : { artX: slot.artX, artY: ROOFLINE_Y, radius: slot.radius, opacity: 1 });
    const startArtX = Math.max(entryArtX, waitingSlot.artX);
    const approachProgress = easeOutCubic(cycleSeconds / DOT_APPROACH_SECONDS);
    waitingDots.push({
        artX: startArtX + (waitingSlot.artX - startArtX) * approachProgress,
        artY: ROOFLINE_Y,
        radius: waitingSlot.radius,
        opacity: clampUnit(cycleSeconds / DOT_ENTRY_FADE_SECONDS),
    });
    return waitingDots;
}
/**
 * How long the big arc takes to turn one dot. It starts as the front roofline dot starts
 * shrinking and carries on, easing to a stop, while the queue moves up; it must land before the
 * loop restarts (DOT_LEAVE_SECONDS + DOT_SHIFT_SECONDS).
 */
export const DOME_ARC_TURN_SECONDS = 2;
/**
 * The big dotted arc `elapsedSeconds` into the roofline dots' loop. It turns in steps, as if the
 * front roofline dot leaving drives it: as that dot starts shrinking away the arc turns one dot's
 * spacing (2°) counterclockwise around its center, up out of the road arch's V, across the
 * roofline, over the dome and down to the roofline at the left, a new dot rising out of the V as
 * the first sinks at the left. The rest of the loop it holds still, its dots where the logo has
 * them (which is also how they stay with reduced motion).
 */
export function domeArcDotsAt(elapsedSeconds) {
    const { firstAngle, angleStep, dotCount, dotRadius } = DOME_ARC;
    const turnStartSeconds = DOT_APPROACH_SECONDS - DOT_LEAVE_SECONDS;
    const turnSeconds = dotCycleSecondsAt(elapsedSeconds) - turnStartSeconds;
    // A whole step lands where it started, so the arc can rest at 1 until the loop restarts at 0.
    const stepProgress = easeInOutCubic(clampUnit(turnSeconds / DOME_ARC_TURN_SECONDS));
    const arcDots = [];
    // One more dot than the arc holds: the one rising out of the V while the first one sinks.
    for (let dotIndex = 0; dotIndex <= dotCount; dotIndex++) {
        const visibleShare = dotIndex === 0 ? 1 - stepProgress : dotIndex === dotCount ? stepProgress : 1;
        arcDots.push({
            ...domeArcPoint(firstAngle + (dotIndex - stepProgress) * angleStep),
            radius: dotRadius * visibleShare,
            opacity: visibleShare,
        });
    }
    return arcDots;
}
