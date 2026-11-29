/**
 * What `CivicCenterCanvas` draws, and where, in the logo's art pixels (y grows downward).
 *
 * The logo supplies the dome, the spire, the roofline and the road arch's swoosh, drawn as in
 * the logo with nothing added beneath the roofline. Two things are added around it: the
 * roofline running on to the right edge, and the hills behind the building (from photos of the
 * Civic Center). Two sets of the logo's dots are taken out of the still drawing and set moving
 * (see civicCenterRendering.js): the big dotted arc over the dome and down to the road arch's
 * V, which turns, and the trail on the roofline, which queues.
 *
 * Measurements are in art pixel coordinates, where pixel n spans n to n + 1.
 */
/**
 * The Civic Center drawing inside the color logo PNG (1322 × 648): the left 958 pixels hold the
 * dome, spire, roofline and its trailing dots. The "COUNTY OF MARIN" text is the box above
 * y = 500 from x = 600 rightwards (measured: text x 614–1321, y 137–461; the drawing has no
 * ink there, its parts right of x = 560 all start below y = 541).
 */
export const CIVIC_CENTER_ART = {
    width: 958,
    height: 648,
    textBox: { left: 600, top: 0, width: 358, height: 500 },
    spireX: 457,
};
/** The logo's horizon line, the building's roofline (ink rows 544 to 548). */
export const ROOFLINE_Y = 546.5;
/** The logo's solid roofline stops here; its dot trail runs on to x = 957. */
const LOGO_ROOFLINE_END_X = 869;
/**
 * The logo's dot trail, front (left) to back: five dots shrinking and spreading out to the
 * right, like a queue fading into the distance (measured: ink columns 872–881, 888–896,
 * 906–913, 926–933, 952–957, each centered on the roofline).
 */
export const ROOFLINE_DOT_SLOTS = [
    { artX: 877, radius: 5 },
    { artX: 892.5, radius: 4.5 },
    { artX: 910, radius: 4 },
    { artX: 930, radius: 3.5 },
    { artX: 955, radius: 3 },
];
/** Next in line behind the trail: its spacing and shrinking carried on one more step. */
export const ROOFLINE_DOT_WAITING_SLOT = { artX: 985, radius: 2.5 };
/** The box that holds the dot trail in the logo art, erased so the dots can move. */
export const ROOFLINE_DOT_TRAIL_BOX = { left: 870, top: 536, width: 88, height: 20 };
const DEGREES = Math.PI / 180;
/**
 * The big dotted arc: 53 dots, 9 px across, evenly spaced on one circle from the roofline at
 * the left, over the dome, across the roofline beside the spire's foot and on down to the V of
 * the road arch. Angles are clockwise from +x (y grows downward). Measured: a least-squares
 * circle and spacing through the dots' centers place every dot within 2.5 px (most within 1).
 */
export const DOME_ARC = {
    centerX: 251.8,
    centerY: 800.1,
    radius: 353,
    firstAngle: -134.675 * DEGREES,
    angleStep: 2.0145 * DEGREES,
    dotCount: 53,
    dotRadius: 4.5,
    /**
     * The dot where the arc crosses the roofline is fused with the line's ink, so no circle can
     * erase it alone; ROOFLINE_CROSSING_ERASE_BOXES take it with the line's start.
     */
    rooflineCrossingIndex: 44,
    /**
     * Erasing the dots from the logo: circles this size at the fitted centers take each dot
     * (antialiased edge and offsets included, but for a few faint edge pixels) without touching
     * the scallops inside the arc, the roofline or the V.
     */
    eraseRadius: 6,
};
/**
 * The roofline right of the spire starts exactly where the big arc crosses it, its crossing
 * dot fused into its end, so the turning dots would slide through the end of the line. These
 * boxes erase the line's first 19 px and that dot, so the line starts at x = 510 and the dots
 * pass through a gap. Measured from the logo's ink to miss its neighbors: the arc's previous
 * dot (x ≤ 490), the spire's leg (rows ≤ 540), the tooth below (x ≤ 492) and the next bead
 * (rows ≥ 550 from x = 503).
 */
export const ROOFLINE_CROSSING_ERASE_BOXES = [
    { left: 491, top: 541, width: 19, height: 8 },
    { left: 493, top: 549, width: 7, height: 2 },
];
/** A point on the big dotted arc. */
export function domeArcPoint(angle) {
    return {
        artX: DOME_ARC.centerX + DOME_ARC.radius * Math.cos(angle),
        artY: DOME_ARC.centerY + DOME_ARC.radius * Math.sin(angle),
    };
}
/** The roofline extension is finer than the logo's lines (5 art px), so the logo stays in front. */
export const EXTENSION_LINE_WIDTH = 2.2;
/** Share of the canvas height the logo drawing fills, and where its spire stands across. */
const DRAWING_HEIGHT_SHARE = 0.9;
const SPIRE_WIDTH_SHARE = 0.24;
/** On narrow screens the drawing never grows wider than this share of the canvas. */
const MAX_DRAWING_WIDTH_SHARE = 1.1;
export const NEAR_RIDGE_STIPPLE = { peak: 0.8, falloff: 20, body: 0.6 };
export const FAR_RIDGE_STIPPLE = { peak: 0.5, falloff: 14, body: 0.3 };
export const DISTANT_RIDGE_STIPPLE = { peak: 0.4, falloff: 12, body: 0.22 };
/**
 * Sizes the drawing to the canvas height (narrower on small screens) with its spire left of
 * center, so it stands beside the centered sign-in card, and sits it on the bottom edge. Its
 * dome may run off the left edge, like the arc on the stencil.so poster.
 */
export function placeCivicCenter(gridWidth, gridHeight) {
    const scale = Math.min((gridHeight * DRAWING_HEIGHT_SHARE) / CIVIC_CENTER_ART.height, (gridWidth * MAX_DRAWING_WIDTH_SHARE) / CIVIC_CENTER_ART.width);
    const bottomMargin = (gridHeight * (1 - DRAWING_HEIGHT_SHARE)) / 2;
    return {
        left: gridWidth * SPIRE_WIDTH_SHARE - CIVIC_CENTER_ART.spireX * scale,
        top: gridHeight - bottomMargin - CIVIC_CENTER_ART.height * scale,
        scale,
    };
}
/** The art x at the right edge of a grid `gridWidth` cells wide. */
export function viewRightArtX(placement, gridWidth) {
    return (gridWidth - placement.left) / placement.scale;
}
/**
 * The roofline carried on from the end of the logo's solid line to the right edge of the view
 * (`toArtX`), under the dot trail; none when the view ends before the line does.
 */
export function buildRooflineExtension(toArtX) {
    return toArtX > LOGO_ROOFLINE_END_X
        ? [{ fromX: LOGO_ROOFLINE_END_X, fromY: ROOFLINE_Y, toX: toArtX, toY: ROOFLINE_Y }]
        : [];
}
/**
 * Ridgelines of the three ranges of hills behind the building, near to distant (art y, smaller
 * is higher). Gentle sums of sines, rising to the right as the hills do behind the Civic Center
 * seen from the lagoon. The distant range reaches up past the spire's middle, so the hills fill
 * the upper part of the canvas too.
 */
export function nearRidgeY(artX) {
    return (384 -
        32 * Math.sin(artX / 160 + 0.6) -
        16 * Math.sin(artX / 67 + 2.1) -
        0.05 * (artX - 700));
}
export function farRidgeY(artX) {
    return (286 -
        26 * Math.sin(artX / 230 + 1.7) -
        11 * Math.sin(artX / 89 + 0.3) -
        0.06 * (artX - 700));
}
export function distantRidgeY(artX) {
    return (175 -
        30 * Math.sin(artX / 310 + 0.9) -
        12 * Math.sin(artX / 113 + 2.4) -
        0.07 * (artX - 700));
}
/** Stipple density at `depth` art pixels below a ridgeline (0 above it). */
export function ridgeDensity(depth, ridgeStipple) {
    if (depth < 0) {
        return 0;
    }
    const { peak, falloff, body } = ridgeStipple;
    return body + (peak - body) * Math.exp(-depth / falloff);
}
/**
 * Stipple density of the near hill at art height `artY`, given that column's ridgeline. The
 * hills stop at the roofline, the foot of the building in front of them.
 */
export function nearHillDensity(artY, nearRidgeArtY) {
    return artY >= ROOFLINE_Y ? 0 : ridgeDensity(artY - nearRidgeArtY, NEAR_RIDGE_STIPPLE);
}
/**
 * Stipple density of a hill behind another (the far one, the distant one): only where the hill
 * in front, whose ridgeline is `frontRidgeArtY`, doesn't hide it.
 */
export function hillBehindDensity(artY, frontRidgeArtY, ridgeArtY, ridgeStipple) {
    return artY >= frontRidgeArtY ? 0 : ridgeDensity(artY - ridgeArtY, ridgeStipple);
}
