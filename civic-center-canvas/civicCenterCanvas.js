import { buildRooflineExtension, CIVIC_CENTER_ART, DOME_ARC, domeArcPoint, EXTENSION_LINE_WIDTH, ROOFLINE_CROSSING_ERASE_BOXES, placeCivicCenter, ROOFLINE_DOT_TRAIL_BOX, viewRightArtX, } from './civicCenterDrawing.js';
import { advanceParticle, buildParticleField, CELL_SIZE, computeDistanceField, domeArcDotsAt, logoInkColor, maxInkPerCell, nearestDistanceField, parseHexColor, particleCountFor, particleOpacity, renderStipple, respawnParticle, rooflineDotsAt, } from './civicCenterRendering.js';
const countyOfMarinLogoUrl = new URL('./county-of-marin-logo.png', import.meta.url).href;
/**
 * Canvas pixels drawn at most. Above it the canvas renders below the device pixel ratio and CSS
 * scales it up, which keeps the one-off stipple pass and every particle frame cheap.
 */
const PIXEL_BUDGET = 2_200_000;
const MIN_RENDER_SCALE = 0.75;
const PARTICLE_MAX_OPACITY = 0.85;
/** A frame after a long pause (background tab) moves particles at most this far in time. */
const MAX_FRAME_SECONDS = 0.05;
/**
 * Repainting the still layer takes about 0.1 s, so a resize waits until the window has held
 * its size this long; meanwhile CSS stretches the previous paint.
 */
const RESIZE_SETTLE_MILLISECONDS = 150;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
/**
 * Decorative backdrop: the Civic Center from the County logo (dome, spire, roofline; the text
 * cut away), its roofline running on to the right edge and hills behind it from photos of the
 * building, stippled with a dithered halo and particles that drift along its lines. The logo's
 * dome arc turns a dot at a time, and its dots on the roofline move up in a looping queue. It
 * fills its positioned parent and is hidden from assistive technology. With reduced motion the
 * particles and dots hold still.
 *
 * Colors come from the custom properties in civic-center-canvas.css. The logo part is the color
 * logo file, read through a canvas, so there's one source for it; civicCenterDrawing.js says
 * what's added and where.
 */
export function mountCivicCenterCanvas(container) {
    container.classList.add('civic-center-canvas');
    container.setAttribute('aria-hidden', 'true');
    const stillCanvas = document.createElement('canvas');
    const particleCanvas = document.createElement('canvas');
    stillCanvas.className = 'civic-center-canvas__layer';
    particleCanvas.className = 'civic-center-canvas__layer';
    container.append(stillCanvas, particleCanvas);
    const stopCanvas = runCivicCenterCanvas({ container, stillCanvas, particleCanvas }, () => container.classList.add('civic-center-canvas--drawn'));
    return () => {
        stopCanvas();
        stillCanvas.remove();
        particleCanvas.remove();
        container.classList.remove('civic-center-canvas', 'civic-center-canvas--drawn');
    };
}
/**
 * Loads the art, paints once it's in, repaints when the container settles at a new size and
 * runs the particles and moving dots unless reduced motion is on. Returns the cleanup.
 */
function runCivicCenterCanvas(canvasElements, onFirstPaint) {
    const artImage = new Image();
    let scene = null;
    let animationFrameId;
    let rebuildTimeoutId;
    let lastFrameTime;
    /** Time into the moving dots' loops; stays 0 (dots at rest) with reduced motion. */
    let dotClockSeconds = 0;
    let resizeObserver;
    let reducedMotionQuery;
    const rebuildIfResized = () => {
        rebuildTimeoutId = undefined;
        const { width: cssWidth, height: cssHeight } = canvasElements.container.getBoundingClientRect();
        if (scene && scene.cssWidth === cssWidth && scene.cssHeight === cssHeight) {
            return;
        }
        scene = buildScene(canvasElements, artImage);
        if (scene) {
            drawMovingLayer(scene, dotClockSeconds);
        }
    };
    const scheduleRebuild = () => {
        window.clearTimeout(rebuildTimeoutId);
        rebuildTimeoutId = window.setTimeout(rebuildIfResized, RESIZE_SETTLE_MILLISECONDS);
    };
    const animateParticles = (frameTime) => {
        const elapsedSeconds = lastFrameTime === undefined
            ? 0
            : Math.min(MAX_FRAME_SECONDS, (frameTime - lastFrameTime) / 1000);
        lastFrameTime = frameTime;
        dotClockSeconds += elapsedSeconds;
        if (scene) {
            for (const particle of scene.particles) {
                advanceParticle(particle, scene.particleField, elapsedSeconds, Math.random);
            }
            drawMovingLayer(scene, dotClockSeconds);
        }
        animationFrameId = requestAnimationFrame(animateParticles);
    };
    const stopAnimation = () => {
        if (animationFrameId !== undefined) {
            cancelAnimationFrame(animationFrameId);
            animationFrameId = undefined;
        }
    };
    const followMotionPreference = () => {
        stopAnimation();
        if (!reducedMotionQuery?.matches) {
            lastFrameTime = undefined;
            animationFrameId = requestAnimationFrame(animateParticles);
        }
        else if (dotClockSeconds !== 0) {
            // Put the dots back where the logo has them rather than freezing them mid-move.
            dotClockSeconds = 0;
            if (scene) {
                drawMovingLayer(scene, dotClockSeconds);
            }
        }
    };
    // Everything waits for the art, so nothing runs where images never load (jsdom in tests).
    // Cleanup removes this listener, so it never runs after unmount.
    const handleArtLoaded = () => {
        rebuildIfResized();
        onFirstPaint();
        resizeObserver = new ResizeObserver(scheduleRebuild);
        resizeObserver.observe(canvasElements.container);
        reducedMotionQuery = window.matchMedia(REDUCED_MOTION_QUERY);
        reducedMotionQuery.addEventListener('change', followMotionPreference);
        followMotionPreference();
    };
    artImage.addEventListener('load', handleArtLoaded);
    artImage.src = countyOfMarinLogoUrl;
    return () => {
        artImage.removeEventListener('load', handleArtLoaded);
        stopAnimation();
        window.clearTimeout(rebuildTimeoutId);
        resizeObserver?.disconnect();
        reducedMotionQuery?.removeEventListener('change', followMotionPreference);
    };
}
/** Sizes both canvases to the container, paints the still layer and seeds the particles. */
function buildScene({ container, stillCanvas, particleCanvas }, artImage) {
    const { width: cssWidth, height: cssHeight } = container.getBoundingClientRect();
    const palette = readPalette(container);
    const stillContext = stillCanvas.getContext('2d');
    const particleContext = particleCanvas.getContext('2d');
    if (cssWidth < 1 || cssHeight < 1 || !palette || !stillContext || !particleContext) {
        return null;
    }
    const renderScale = Math.max(MIN_RENDER_SCALE, Math.min(window.devicePixelRatio || 1, Math.sqrt(PIXEL_BUDGET / (cssWidth * cssHeight))));
    const pixelWidth = Math.round(cssWidth * renderScale);
    const pixelHeight = Math.round(cssHeight * renderScale);
    const gridWidth = Math.ceil(pixelWidth / CELL_SIZE);
    const gridHeight = Math.ceil(pixelHeight / CELL_SIZE);
    const placement = placeCivicCenter(gridWidth, gridHeight);
    const inkCanvas = document.createElement('canvas');
    inkCanvas.width = pixelWidth;
    inkCanvas.height = pixelHeight;
    const inkContext = inkCanvas.getContext('2d', { willReadFrequently: true });
    if (!inkContext) {
        return null;
    }
    const toInkLayer = (pixelInkAlpha) => ({
        pixelInkAlpha,
        distanceField: computeDistanceField(maxInkPerCell(pixelInkAlpha, pixelWidth, pixelHeight), gridWidth, gridHeight),
    });
    // The halo and particles follow the logo as drawn, its moving dots at rest; its ink pixels
    // leave those dots out, as the moving layer draws them.
    const logoHaloAlpha = drawLogoInk(inkContext, artImage, placement, false);
    const logoInk = {
        pixelInkAlpha: drawLogoInk(inkContext, artImage, placement, true),
        distanceField: toInkLayer(logoHaloAlpha).distanceField,
    };
    const extensionInk = toInkLayer(drawExtensionInk(inkContext, placement, gridWidth));
    stillCanvas.width = pixelWidth;
    stillCanvas.height = pixelHeight;
    particleCanvas.width = pixelWidth;
    particleCanvas.height = pixelHeight;
    const stillImage = stillContext.createImageData(pixelWidth, pixelHeight);
    renderStipple({
        logoInk,
        extensionInk,
        gridWidth,
        gridHeight,
        placement,
        pixelWidth,
        pixelHeight,
        palette,
    }, stillImage.data);
    stillContext.putImageData(stillImage, 0, 0);
    const particleField = buildParticleField(nearestDistanceField(logoInk.distanceField, extensionInk.distanceField), gridWidth, gridHeight, placement.scale);
    const particles = Array.from({ length: particleCountFor(particleField) }, () => {
        const particle = respawnParticle({ x: 0, y: 0, speed: 0, age: 0, lifetime: 1 }, particleField, Math.random);
        // Stagger the first generation so particles don't all fade in together.
        particle.age = Math.random() * particle.lifetime;
        return particle;
    });
    const { red, green, blue } = palette.stroke;
    const dotColor = logoInkColor(palette);
    return {
        cssWidth,
        cssHeight,
        particleContext,
        particleField,
        particles,
        particleColor: `rgb(${red} ${green} ${blue})`,
        placement,
        dotEntryArtX: viewRightArtX(placement, gridWidth),
        dotColor: `rgb(${dotColor.red} ${dotColor.green} ${dotColor.blue})`,
    };
}
/**
 * Ink alpha (0–255) per canvas pixel of the logo's drawing, placed and scaled, its text and
 * the roofline's start at the big arc erased and, with `withoutMovingDots`, its big arc's dots
 * and roofline dots too (the moving layer draws them). The logo is black ink on transparency, so its alpha is the ink.
 */
function drawLogoInk(inkContext, artImage, placement, withoutMovingDots) {
    const { width: artWidth, height: artHeight, textBox } = CIVIC_CENTER_ART;
    withArtTransform(inkContext, placement, () => {
        inkContext.drawImage(artImage, 0, 0, artWidth, artHeight, 0, 0, artWidth, artHeight);
        inkContext.clearRect(textBox.left, textBox.top, textBox.width, textBox.height);
        for (const eraseBox of ROOFLINE_CROSSING_ERASE_BOXES) {
            inkContext.clearRect(eraseBox.left, eraseBox.top, eraseBox.width, eraseBox.height);
        }
        if (withoutMovingDots) {
            const { left, top, width, height } = ROOFLINE_DOT_TRAIL_BOX;
            inkContext.clearRect(left, top, width, height);
            inkContext.globalCompositeOperation = 'destination-out';
            inkContext.beginPath();
            for (let dotIndex = 0; dotIndex < DOME_ARC.dotCount; dotIndex++) {
                if (dotIndex === DOME_ARC.rooflineCrossingIndex) {
                    continue;
                }
                const { artX, artY } = domeArcPoint(DOME_ARC.firstAngle + dotIndex * DOME_ARC.angleStep);
                inkContext.moveTo(artX + DOME_ARC.eraseRadius, artY);
                inkContext.arc(artX, artY, DOME_ARC.eraseRadius, 0, Math.PI * 2);
            }
            inkContext.fill();
        }
    });
    return readInkAlpha(inkContext);
}
/** Ink alpha (0–255) per canvas pixel of the roofline extension from civicCenterDrawing.js. */
function drawExtensionInk(inkContext, placement, gridWidth) {
    const rightEdgeArtX = viewRightArtX(placement, gridWidth);
    withArtTransform(inkContext, placement, () => {
        inkContext.lineWidth = EXTENSION_LINE_WIDTH;
        inkContext.lineCap = 'round';
        inkContext.beginPath();
        for (const line of buildRooflineExtension(rightEdgeArtX)) {
            inkContext.moveTo(line.fromX, line.fromY);
            inkContext.lineTo(line.toX, line.toY);
        }
        inkContext.stroke();
    });
    return readInkAlpha(inkContext);
}
/** Clears the canvas and runs `draw` in art pixel coordinates (the placement is in cells). */
function withArtTransform(inkContext, placement, draw) {
    const pixelScale = placement.scale * CELL_SIZE;
    inkContext.clearRect(0, 0, inkContext.canvas.width, inkContext.canvas.height);
    inkContext.save();
    inkContext.setTransform(pixelScale, 0, 0, pixelScale, placement.left * CELL_SIZE, placement.top * CELL_SIZE);
    draw();
    inkContext.restore();
}
function readInkAlpha(inkContext) {
    const { width: pixelWidth, height: pixelHeight } = inkContext.canvas;
    const { data: inkPixels } = inkContext.getImageData(0, 0, pixelWidth, pixelHeight);
    const pixelInkAlpha = new Uint8Array(pixelWidth * pixelHeight);
    for (let pixelIndex = 0; pixelIndex < pixelInkAlpha.length; pixelIndex++) {
        pixelInkAlpha[pixelIndex] = inkPixels[pixelIndex * 4 + 3];
    }
    return pixelInkAlpha;
}
function readPalette(element) {
    const computedStyle = getComputedStyle(element);
    const ground = parseHexColor(computedStyle.getPropertyValue('--civic-center-canvas-ground'));
    const stroke = parseHexColor(computedStyle.getPropertyValue('--civic-center-canvas-stroke'));
    const haze = parseHexColor(computedStyle.getPropertyValue('--civic-center-canvas-haze'));
    return ground && stroke && haze ? { ground, stroke, haze } : null;
}
/** Clears the moving layer and draws the particles, then the logo's moving dots on top. */
function drawMovingLayer(scene, dotClockSeconds) {
    const { particleContext, particles, placement } = scene;
    particleContext.clearRect(0, 0, particleContext.canvas.width, particleContext.canvas.height);
    particleContext.fillStyle = scene.particleColor;
    for (const particle of particles) {
        const opacity = particleOpacity(particle) * PARTICLE_MAX_OPACITY;
        if (opacity > 0) {
            particleContext.globalAlpha = opacity;
            particleContext.fillRect(Math.floor(particle.x) * CELL_SIZE, Math.floor(particle.y) * CELL_SIZE, CELL_SIZE, CELL_SIZE);
        }
    }
    const pixelScale = placement.scale * CELL_SIZE;
    const movingDots = [
        ...domeArcDotsAt(dotClockSeconds),
        ...rooflineDotsAt(dotClockSeconds, scene.dotEntryArtX),
    ];
    particleContext.fillStyle = scene.dotColor;
    for (const dot of movingDots) {
        if (dot.opacity > 0 && dot.radius > 0) {
            particleContext.globalAlpha = dot.opacity;
            particleContext.beginPath();
            particleContext.arc((placement.left + dot.artX * placement.scale) * CELL_SIZE, (placement.top + dot.artY * placement.scale) * CELL_SIZE, dot.radius * pixelScale, 0, Math.PI * 2);
            particleContext.fill();
        }
    }
    particleContext.globalAlpha = 1;
}
