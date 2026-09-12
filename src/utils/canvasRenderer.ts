import { EffectSettings, EffectType, parseHexColor } from '../types/effects';
import { prefersReducedMotion } from './motion';
import type { PreviewMode } from '../components/Editor';

export type RenderSource = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;

interface RenderGrid {
    cellSize: number;
    cols: number;
    rows: number;
}

interface PreparedPixels {
    tones: Float32Array;
    red: Uint8ClampedArray;
    green: Uint8ClampedArray;
    blue: Uint8ClampedArray;
}

interface PaletteColor {
    r: number;
    g: number;
    b: number;
}

const MAX_RENDER_CELLS = 120_000;
const ASCII_STANDARD = ' .:-=+*#%@';
const ASCII_EXTENDED = " .':,;clodxkO0KXNWM";
const ASCII_BLOCKS = ' \u2591\u2592\u2593\u2588';

const ANIMATED_EFFECTS = new Set<EffectType>(['matrix-rain', 'vhs-glitch', 'grain', 'noise']);

/**
 * Effects that continuously re-render via rAF.
 * Honors `prefers-reduced-motion` so those effects freeze on a single frame.
 * Video/webcam loops are handled separately by the Canvas component.
 */
export function isAnimatedEffect(effect: EffectType): boolean {
    if (prefersReducedMotion()) return false;
    return ANIMATED_EFFECTS.has(effect);
}

export class CanvasEffectRenderer {
    private readonly sampleCanvas = document.createElement('canvas');
    private readonly processedCanvas = document.createElement('canvas');
    private sampleContext: CanvasRenderingContext2D | null = null;
    private processedContext: CanvasRenderingContext2D | null = null;

    render(
        outputCanvas: HTMLCanvasElement,
        source: RenderSource,
        effect: EffectType,
        settings: EffectSettings,
        previewMode: PreviewMode = 'processed'
    ): void {
        const sourceDimensions = getSourceDimensions(source);
        if (!sourceDimensions.width || !sourceDimensions.height) return;

        const grid = getRenderGrid(sourceDimensions.width, sourceDimensions.height, settings.cellSize);
        const width = grid.cols * grid.cellSize;
        const height = grid.rows * grid.cellSize;

        if (outputCanvas.width !== width || outputCanvas.height !== height) {
            outputCanvas.width = width;
            outputCanvas.height = height;
        }

        if (this.sampleCanvas.width !== grid.cols || this.sampleCanvas.height !== grid.rows) {
            this.sampleCanvas.width = grid.cols;
            this.sampleCanvas.height = grid.rows;
            this.sampleContext = this.sampleCanvas.getContext('2d', { willReadFrequently: true });
        }

        if (this.processedCanvas.width !== width || this.processedCanvas.height !== height) {
            this.processedCanvas.width = width;
            this.processedCanvas.height = height;
            this.processedContext = this.processedCanvas.getContext('2d');
        }

        const outputContext = outputCanvas.getContext('2d');
        const sampleContext = this.sampleContext;
        const processedContext = this.processedContext;
        if (!outputContext || !sampleContext || !processedContext) return;

        sampleContext.clearRect(0, 0, grid.cols, grid.rows);
        sampleContext.drawImage(source, 0, 0, grid.cols, grid.rows);
        const pixels = sampleContext.getImageData(0, 0, grid.cols, grid.rows).data;

        outputContext.save();
        outputContext.setTransform(1, 0, 0, 1, 0, 0);
        outputContext.globalAlpha = 1;
        outputContext.filter = 'none';
        outputContext.clearRect(0, 0, width, height);
        outputContext.imageSmoothingEnabled = false;

        if (previewMode === 'original') {
            drawSource(outputContext, source, width, height);
            outputContext.restore();
            return;
        }

        processedContext.save();
        processedContext.setTransform(1, 0, 0, 1, 0, 0);
        processedContext.globalAlpha = 1;
        processedContext.globalCompositeOperation = 'source-over';
        processedContext.filter = 'none';
        processedContext.clearRect(0, 0, width, height);
        drawProcessed(processedContext, pixels, grid.cols, grid.rows, grid.cellSize, effect, settings);
        processedContext.restore();

        const effectOpacity = clamp(settings.fxOpacity, 0, 1);
        const filter = settings.blur > 0 ? `blur(${settings.blur}px)` : 'none';

        if (previewMode === 'split') {
            drawSource(outputContext, source, width, height);
            const splitX = Math.floor(width / 2);
            outputContext.save();
            outputContext.beginPath();
            outputContext.rect(0, 0, splitX, height);
            outputContext.clip();
            // A fully opaque effect should match processed mode exactly. Clear the
            // original from the processed half so transparent effect backgrounds do
            // not reveal the source only in split view.
            if (effectOpacity >= 1) {
                outputContext.clearRect(0, 0, splitX, height);
            }
            outputContext.globalAlpha = effectOpacity;
            outputContext.filter = filter;
            outputContext.drawImage(this.processedCanvas, 0, 0);
            outputContext.restore();

            outputContext.strokeStyle = '#00ff41';
            outputContext.lineWidth = 2;
            outputContext.beginPath();
            outputContext.moveTo(splitX, 0);
            outputContext.lineTo(splitX, height);
            outputContext.stroke();
        } else {
            if (effectOpacity < 1) {
                drawSource(outputContext, source, width, height);
            }
            outputContext.globalAlpha = effectOpacity;
            outputContext.filter = filter;
            outputContext.drawImage(this.processedCanvas, 0, 0);
        }

        outputContext.restore();
    }
}

function drawSource(
    context: CanvasRenderingContext2D,
    source: RenderSource,
    width: number,
    height: number
): void {
    const dimensions = getSourceDimensions(source);
    context.drawImage(source, 0, 0, dimensions.width, dimensions.height, 0, 0, width, height);
}

function getSourceDimensions(source: RenderSource): { width: number; height: number } {
    if (source instanceof HTMLVideoElement) {
        return { width: source.videoWidth || 0, height: source.videoHeight || 0 };
    }
    if (source instanceof HTMLImageElement) {
        return {
            width: source.naturalWidth || source.width || 0,
            height: source.naturalHeight || source.height || 0,
        };
    }
    return { width: source.width, height: source.height };
}

function getRenderGrid(width: number, height: number, requestedCellSize: number): RenderGrid {
    let cellSize = Math.max(1, Math.floor(requestedCellSize));
    let cols = Math.max(1, Math.floor(width / cellSize));
    let rows = Math.max(1, Math.floor(height / cellSize));
    const totalCells = cols * rows;

    if (totalCells > MAX_RENDER_CELLS) {
        const scale = Math.sqrt(totalCells / MAX_RENDER_CELLS);
        cellSize = Math.max(cellSize, Math.ceil(cellSize * scale));
        cols = Math.max(1, Math.floor(width / cellSize));
        rows = Math.max(1, Math.floor(height / cellSize));
    }

    return { cellSize, cols, rows };
}

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

function getCharacterSet(settings: EffectSettings): string {
    switch (settings.characterSet) {
        case 'extended':
            return ASCII_EXTENDED;
        case 'blocks':
            return ASCII_BLOCKS;
        case 'custom':
            return settings.customCharacters || ASCII_STANDARD;
        default:
            return ASCII_STANDARD;
    }
}

function getBackgroundColor(settings: EffectSettings): string {
    const color = parseHexColor(settings.bgColor) ?? { r: 10, g: 10, b: 10 };
    return `rgba(${color.r}, ${color.g}, ${color.b}, ${clamp(settings.backgroundOpacity, 0, 1)})`;
}

function preparePixels(
    pixels: Uint8ClampedArray,
    cols: number,
    rows: number,
    settings: EffectSettings,
    forceInvert: boolean
): PreparedPixels {
    const totalCells = cols * rows;
    const tones = new Float32Array(totalCells);
    const red = new Uint8ClampedArray(totalCells);
    const green = new Uint8ClampedArray(totalCells);
    const blue = new Uint8ClampedArray(totalCells);
    const contrast = (settings.contrast + 100) / 100;
    const brightness = settings.brightness / 100;

    const adjust = (value: number) => {
        const adjusted = ((value / 255 - 0.5) * contrast + 0.5 + brightness) * 255;
        return clamp(forceInvert ? 255 - adjusted : adjusted, 0, 255);
    };

    for (let index = 0; index < totalCells; index++) {
        const pixelIndex = index * 4;
        const r = adjust(pixels[pixelIndex]);
        const g = adjust(pixels[pixelIndex + 1]);
        const b = adjust(pixels[pixelIndex + 2]);
        red[index] = r;
        green[index] = g;
        blue[index] = b;
        tones[index] = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 255;
    }

    return { tones, red, green, blue };
}

function drawProcessed(
    context: CanvasRenderingContext2D,
    pixels: Uint8ClampedArray,
    cols: number,
    rows: number,
    cellSize: number,
    effect: EffectType,
    settings: EffectSettings
): void {
    const width = cols * cellSize;
    const height = rows * cellSize;
    const charset = getCharacterSet(settings);
    const shouldInvert = settings.invert || effect === 'invert';
    const prepared = preparePixels(pixels, cols, rows, settings, shouldInvert);
    const { tones } = prepared;
    // Freeze time-based effects (matrix rain, VHS, grain, noise overlay) when the
    // user prefers reduced motion — covers both the 2D Canvas path and ModelViewer,
    // which keeps rAF running for orbit controls / GL animation.
    const now = prefersReducedMotion() ? 0 : performance.now();

    context.fillStyle = getBackgroundColor(settings);
    context.fillRect(0, 0, width, height);
    context.font = `${Math.max(1, cellSize * settings.spacing)}px "IBM Plex Mono", monospace`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';

    switch (effect) {
        case 'convolution':
            drawConvolution(context, prepared, cols, rows, cellSize, settings);
            break;
        case 'edge-detection':
        case 'edge-lines':
            drawEdges(context, prepared, cols, rows, cellSize, settings, effect === 'edge-lines');
            break;
        case 'threshold':
            drawThreshold(context, tones, cols, rows, cellSize, settings);
            break;
        case 'matrix-dots':
            drawMatrixDots(context, prepared, cols, rows, cellSize, settings);
            break;
        case 'matrix-rain':
            drawMatrixRain(context, prepared, cols, rows, cellSize, settings, charset, now);
            break;
        case 'halftone':
            if (settings.cmykSeparation) {
                drawCmykHalftone(context, prepared, cols, rows, cellSize, settings);
            } else {
                drawHalftone(context, prepared, cols, rows, cellSize, settings);
            }
            break;
        case 'halftone-cmyk':
            drawCmykHalftone(context, prepared, cols, rows, cellSize, settings);
            break;
        case 'halftone-dots':
            drawHalftoneDots(context, prepared, cols, rows, cellSize, settings);
            break;
        case 'crosses':
            drawCrosses(context, prepared, cols, rows, cellSize, settings);
            break;
        case 'pixelate':
        case 'pixel-grid':
        case 'mosaic':
        case 'invert':
            drawPixelEffect(context, prepared, cols, rows, cellSize, settings, effect);
            break;
        case 'led':
            drawLed(context, prepared, cols, rows, cellSize, settings);
            break;
        case 'dithering':
            drawDithering(context, tones, cols, rows, cellSize, settings);
            break;
        case 'pixel-sorting':
            drawPixelSorting(context, prepared, cols, rows, cellSize, settings);
            break;
        case 'vhs-glitch':
            drawVhs(context, prepared, cols, rows, cellSize, settings, now);
            break;
        case 'grain':
            drawGrain(context, prepared, cols, rows, cellSize, settings, now);
            break;
        case 'noise':
            drawNoise(context, prepared, cols, rows, cellSize, settings, now);
            break;
        case 'scanlines':
            drawBasePixels(context, prepared, cols, rows, cellSize, settings);
            drawScanlines(context, width, height, settings.scanlineIntensity);
            break;
        case 'ascii':
        default:
            drawAscii(context, prepared, cols, rows, cellSize, settings, charset);
            break;
    }

    // Noise overlay applies to every effect except the dedicated noise effect
    // (which already injects noise into its base pass). Scanlines intentionally
    // allow overlay noise so the Security Cam preset and CRT slider work.
    if (settings.noiseOverlayIntensity > 0 && effect !== 'noise') {
        drawNoiseOverlay(context, width, height, settings.noiseOverlayIntensity, settings.noiseColor, now);
    }
    if (settings.scanlines && effect !== 'scanlines') {
        drawScanlines(context, width, height, settings.scanlineIntensity);
    }
}

function colorFor(
    prepared: PreparedPixels,
    index: number,
    settings: EffectSettings,
    forceColor = false
): string {
    if (settings.colored || forceColor) {
        return `rgb(${prepared.red[index]}, ${prepared.green[index]}, ${prepared.blue[index]})`;
    }
    const gray = Math.round(prepared.tones[index] * 255);
    return `rgb(${gray}, ${gray}, ${gray})`;
}

function drawAscii(
    context: CanvasRenderingContext2D,
    prepared: PreparedPixels,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings,
    charset: string
): void {
    forEachCell(cols, rows, (x, y, index) => {
        const characterIndex = Math.floor(prepared.tones[index] * (charset.length - 1));
        context.fillStyle = settings.colored ? colorFor(prepared, index, settings) : settings.fgColor;
        context.fillText(charset[characterIndex] ?? ' ', x * cellSize + cellSize / 2, y * cellSize + cellSize / 2);
    });
}

function drawThreshold(
    context: CanvasRenderingContext2D,
    tones: Float32Array,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings
): void {
    forEachCell(cols, rows, (x, y, index) => {
        context.fillStyle = tones[index] >= settings.threshold ? settings.fgColor : settings.bgColor;
        context.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
    });
}

function drawEdges(
    context: CanvasRenderingContext2D,
    prepared: PreparedPixels,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings,
    asCharacters: boolean
): void {
    for (let y = 1; y < rows - 1; y++) {
        for (let x = 1; x < cols - 1; x++) {
            const topLeft = prepared.tones[(y - 1) * cols + x - 1];
            const top = prepared.tones[(y - 1) * cols + x];
            const topRight = prepared.tones[(y - 1) * cols + x + 1];
            const left = prepared.tones[y * cols + x - 1];
            const right = prepared.tones[y * cols + x + 1];
            const bottomLeft = prepared.tones[(y + 1) * cols + x - 1];
            const bottom = prepared.tones[(y + 1) * cols + x];
            const bottomRight = prepared.tones[(y + 1) * cols + x + 1];
            // Normalize the classic Sobel kernels by four so the existing 0–1
            // threshold control keeps a useful, predictable range.
            const gx = (
                -topLeft + topRight
                - 2 * left + 2 * right
                - bottomLeft + bottomRight
            ) / 4;
            const gy = (
                -topLeft - 2 * top - topRight
                + bottomLeft + 2 * bottom + bottomRight
            ) / 4;
            const strength = Math.hypot(gx, gy);
            if (strength < settings.threshold) continue;

            context.fillStyle = settings.colored
                ? colorFor(prepared, y * cols + x, settings)
                : settings.fgColor;
            if (asCharacters) {
                const character = Math.abs(gy) > Math.abs(gx) * 1.5
                    ? '-'
                    : Math.abs(gx) > Math.abs(gy) * 1.5
                        ? '|'
                        : gx * gy > 0 ? '\\' : '/';
                context.fillText(character, x * cellSize + cellSize / 2, y * cellSize + cellSize / 2);
            } else {
                context.globalAlpha = clamp(strength * 2, 0, 1);
                context.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
                context.globalAlpha = 1;
            }
        }
    }
}

function drawConvolution(
    context: CanvasRenderingContext2D,
    prepared: PreparedPixels,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings
): void {
    const kernel = [0, -1, 0, -1, 5, -1, 0, -1, 0];
    forEachCell(cols, rows, (x, y) => {
        let r = 0;
        let g = 0;
        let b = 0;
        for (let ky = -1; ky <= 1; ky++) {
            for (let kx = -1; kx <= 1; kx++) {
                const sx = clamp(x + kx, 0, cols - 1);
                const sy = clamp(y + ky, 0, rows - 1);
                const sourceIndex = sy * cols + sx;
                const weight = kernel[(ky + 1) * 3 + kx + 1];
                r += prepared.red[sourceIndex] * weight;
                g += prepared.green[sourceIndex] * weight;
                b += prepared.blue[sourceIndex] * weight;
            }
        }
        if (!settings.colored) {
            const gray = clamp(r * 0.2126 + g * 0.7152 + b * 0.0722, 0, 255);
            r = gray;
            g = gray;
            b = gray;
        }
        context.fillStyle = `rgb(${clamp(r, 0, 255)}, ${clamp(g, 0, 255)}, ${clamp(b, 0, 255)})`;
        context.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
    });
}

function drawMatrixDots(
    context: CanvasRenderingContext2D,
    prepared: PreparedPixels,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings
): void {
    forEachCell(cols, rows, (x, y, index) => {
        const radius = Math.max(0.5, prepared.tones[index] * cellSize * 0.45);
        context.fillStyle = settings.colored ? colorFor(prepared, index, settings) : settings.fgColor;
        context.beginPath();
        context.arc(x * cellSize + cellSize / 2, y * cellSize + cellSize / 2, radius, 0, Math.PI * 2);
        context.fill();
    });
}

function drawMatrixRain(
    context: CanvasRenderingContext2D,
    prepared: PreparedPixels,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings,
    charset: string,
    now: number
): void {
    const trailLength = Math.max(2, Math.floor(settings.trailLength));
    const time = now * 0.001 * Math.max(0.1, settings.speed);
    const foreground = parseHexColor(settings.fgColor) ?? { r: 0, g: 255, b: 65 };
    context.shadowColor = settings.fgColor;
    context.shadowBlur = settings.glow * cellSize;

    forEachCell(cols, rows, (x, y, index) => {
        const sourceTone = prepared.tones[index];
        const head = (time * 8 + hash(x, 17, 0) * (rows + trailLength)) % (rows + trailLength);
        const distance = ((head - y) + rows + trailLength) % (rows + trailLength);
        const trail = clamp(1 - distance / trailLength, 0, 1);
        const strength = clamp(sourceTone * 0.35 + trail, 0, 1);
        if (strength <= 0.03) return;

        const timeBucket = Math.floor(time * (1 + settings.randomization * 8));
        const randomCharacter = hash(x, y, timeBucket);
        const toneCharacter = sourceTone * (charset.length - 1);
        const characterIndex = Math.floor(
            clamp(
                toneCharacter * (1 - settings.randomization) + randomCharacter * (charset.length - 1) * settings.randomization,
                0,
                charset.length - 1
            )
        );
        if (settings.colored) {
            context.fillStyle = colorFor(prepared, index, settings);
        } else {
            context.fillStyle = `rgb(${Math.round(foreground.r * strength)}, ${Math.round(foreground.g * strength)}, ${Math.round(foreground.b * strength)})`;
        }
        context.fillText(charset[characterIndex] ?? ' ', x * cellSize + cellSize / 2, y * cellSize + cellSize / 2);
    });

    context.shadowBlur = 0;
}

function drawHalftone(
    context: CanvasRenderingContext2D,
    prepared: PreparedPixels,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings
): void {
    const maxRadius = clamp(settings.dotSize / 2, 0.5, cellSize * 0.5);
    const angle = settings.dotAngle * Math.PI / 180;
    forEachCell(cols, rows, (x, y, index) => {
        const radius = Math.max(0.1, (1 - prepared.tones[index]) * maxRadius);
        context.fillStyle = settings.colored ? colorFor(prepared, index, settings) : settings.fgColor;
        context.beginPath();
        context.ellipse(
            x * cellSize + cellSize / 2,
            y * cellSize + cellSize / 2,
            radius,
            Math.max(0.1, radius * 0.72),
            angle,
            0,
            Math.PI * 2
        );
        context.fill();
    });
}

function drawCmykHalftone(
    context: CanvasRenderingContext2D,
    prepared: PreparedPixels,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings
): void {
    const maxRadius = clamp(settings.dotSize / 2, 0.5, cellSize * 0.48);
    const baseAngle = settings.dotAngle * Math.PI / 180;
    const channels = [
        { color: '#00ffff', angle: baseAngle + 15 * Math.PI / 180 },
        { color: '#ff00ff', angle: baseAngle + 75 * Math.PI / 180 },
        { color: '#ffff00', angle: baseAngle },
        { color: '#000000', angle: baseAngle + 45 * Math.PI / 180 },
    ];

    context.save();
    context.globalCompositeOperation = 'multiply';
    forEachCell(cols, rows, (x, y, index) => {
        const r = prepared.red[index] / 255;
        const g = prepared.green[index] / 255;
        const b = prepared.blue[index] / 255;
        const k = 1 - Math.max(r, g, b);
        const denominator = Math.max(0.0001, 1 - k);
        const amounts = [
            (1 - r - k) / denominator,
            (1 - g - k) / denominator,
            (1 - b - k) / denominator,
            k,
        ];
        const centerX = x * cellSize + cellSize / 2;
        const centerY = y * cellSize + cellSize / 2;

        channels.forEach((channel, channelIndex) => {
            const amount = clamp(amounts[channelIndex], 0, 1);
            if (amount <= 0.01) return;
            const offset = cellSize * 0.12;
            context.fillStyle = channel.color;
            context.globalAlpha = amount;
            context.beginPath();
            context.arc(
                centerX + Math.cos(channel.angle) * offset,
                centerY + Math.sin(channel.angle) * offset,
                Math.max(0.1, maxRadius * Math.sqrt(amount)),
                0,
                Math.PI * 2
            );
            context.fill();
        });
    });
    context.restore();
}

function drawHalftoneDots(
    context: CanvasRenderingContext2D,
    prepared: PreparedPixels,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings
): void {
    const maxRadius = clamp(settings.dotSize / 2, 0.5, cellSize * 0.48);
    forEachCell(cols, rows, (x, y, index) => {
        const radius = Math.max(0.1, (1 - prepared.tones[index]) * maxRadius);
        const centerX = x * cellSize + cellSize / 2;
        const centerY = y * cellSize + cellSize / 2;
        context.fillStyle = settings.colored ? colorFor(prepared, index, settings) : settings.fgColor;
        context.beginPath();
        context.arc(centerX, centerY, radius, 0, Math.PI * 2);
        context.fill();
    });
}

function drawCrosses(
    context: CanvasRenderingContext2D,
    prepared: PreparedPixels,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings
): void {
    forEachCell(cols, rows, (x, y, index) => {
        const size = Math.max(1, (1 - prepared.tones[index]) * cellSize * 0.9);
        const thickness = Math.max(1, cellSize * 0.12);
        const centerX = x * cellSize + cellSize / 2;
        const centerY = y * cellSize + cellSize / 2;
        context.fillStyle = settings.colored ? colorFor(prepared, index, settings) : settings.fgColor;
        context.fillRect(centerX - thickness / 2, centerY - size / 2, thickness, size);
        context.fillRect(centerX - size / 2, centerY - thickness / 2, size, thickness);
    });
}

function drawPixelEffect(
    context: CanvasRenderingContext2D,
    prepared: PreparedPixels,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings,
    effect: 'pixelate' | 'pixel-grid' | 'mosaic' | 'invert'
): void {
    const gap = effect === 'pixel-grid' ? Math.min(1, Math.floor(cellSize / 3)) : 0;
    forEachCell(cols, rows, (x, y, index) => {
        let r = prepared.red[index];
        let g = prepared.green[index];
        let b = prepared.blue[index];
        if (effect === 'mosaic') {
            r = quantizeChannel(r, 5);
            g = quantizeChannel(g, 5);
            b = quantizeChannel(b, 5);
        }
        if (!settings.colored && effect !== 'invert') {
            r = g = b = Math.round(prepared.tones[index] * 255);
        }
        context.fillStyle = `rgb(${r}, ${g}, ${b})`;
        context.fillRect(
            x * cellSize + gap,
            y * cellSize + gap,
            Math.max(0, cellSize - gap * 2),
            Math.max(0, cellSize - gap * 2)
        );
    });
}

function drawLed(
    context: CanvasRenderingContext2D,
    prepared: PreparedPixels,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings
): void {
    const foreground = parseHexColor(settings.fgColor) ?? { r: 204, g: 204, b: 204 };
    forEachCell(cols, rows, (x, y, index) => {
        const intensity = prepared.tones[index];
        const radius = Math.max(1, cellSize * (0.16 + intensity * 0.3));
        const centerX = x * cellSize + cellSize / 2;
        const centerY = y * cellSize + cellSize / 2;
        if (settings.colored) {
            context.fillStyle = colorFor(prepared, index, settings);
        } else {
            context.fillStyle = `rgb(${foreground.r * intensity}, ${foreground.g * intensity}, ${foreground.b * intensity})`;
        }
        context.beginPath();
        context.arc(centerX, centerY, radius, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = 'rgba(255,255,255,0.2)';
        context.beginPath();
        context.arc(centerX - radius * 0.25, centerY - radius * 0.25, Math.max(0.5, radius * 0.22), 0, Math.PI * 2);
        context.fill();
    });
}

function drawDithering(
    context: CanvasRenderingContext2D,
    tones: Float32Array,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings
): void {
    const palette = getPalette(settings);
    const levels = palette.length;
    const output = new Uint8Array(tones.length);

    if (settings.ditherAlgorithm === 'floyd-steinberg') {
        const values = new Float32Array(tones);
        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
                const index = y * cols + x;
                const oldValue = clamp(values[index], 0, 1);
                const paletteIndex = Math.round(oldValue * (levels - 1));
                output[index] = paletteIndex;
                const newValue = paletteIndex / (levels - 1);
                const error = oldValue - newValue;
                diffuseError(values, cols, rows, x + 1, y, error * 7 / 16);
                diffuseError(values, cols, rows, x - 1, y + 1, error * 3 / 16);
                diffuseError(values, cols, rows, x, y + 1, error * 5 / 16);
                diffuseError(values, cols, rows, x + 1, y + 1, error / 16);
            }
        }
    } else {
        forEachCell(cols, rows, (x, y, index) => {
            const offset = (bayerThreshold(x, y) - 0.5) / Math.max(1, levels - 1);
            output[index] = Math.round(clamp(tones[index] + offset, 0, 1) * (levels - 1));
        });
    }

    forEachCell(cols, rows, (x, y, index) => {
        const color = palette[output[index]];
        context.fillStyle = `rgb(${color.r}, ${color.g}, ${color.b})`;
        context.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
    });
}

function diffuseError(
    values: Float32Array,
    cols: number,
    rows: number,
    x: number,
    y: number,
    error: number
): void {
    if (x < 0 || x >= cols || y < 0 || y >= rows) return;
    values[y * cols + x] += error;
}

function getPalette(settings: EffectSettings): PaletteColor[] {
    if (settings.colorPalette === 'gameboy') {
        return ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'].map(toPaletteColor);
    }
    if (settings.colorPalette === 'sepia') {
        return ['#2b1b12', '#6b4932', '#b08b61', '#f1dfbd'].map(toPaletteColor);
    }
    // '1bit' (and any legacy value) uses foreground / background colors
    return [settings.bgColor, settings.fgColor].map(toPaletteColor);
}

function toPaletteColor(value: string): PaletteColor {
    return parseHexColor(value) ?? { r: 0, g: 0, b: 0 };
}

function drawPixelSorting(
    context: CanvasRenderingContext2D,
    prepared: PreparedPixels,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings
): void {
    const sortedRed = new Uint8ClampedArray(prepared.red);
    const sortedGreen = new Uint8ClampedArray(prepared.green);
    const sortedBlue = new Uint8ClampedArray(prepared.blue);
    const horizontal = settings.sortDirection === 'horizontal';
    const lineCount = horizontal ? rows : cols;
    const lineLength = horizontal ? cols : rows;

    for (let line = 0; line < lineCount; line++) {
        let start = 0;
        while (start < lineLength) {
            while (start < lineLength && getLineTone(prepared.tones, cols, line, start, horizontal) < settings.sortThreshold) {
                start++;
            }
            if (start >= lineLength) break;
            let end = start + 1;
            while (end < lineLength && getLineTone(prepared.tones, cols, line, end, horizontal) >= settings.sortThreshold) {
                end++;
            }

            const segment: { r: number; g: number; b: number; metric: number }[] = [];
            for (let position = start; position < end; position++) {
                const index = getLineIndex(cols, line, position, horizontal);
                const r = prepared.red[index];
                const g = prepared.green[index];
                const b = prepared.blue[index];
                segment.push({ r, g, b, metric: getSortMetric(r, g, b, settings.sortComparator) });
            }
            segment.sort((a, b) => a.metric - b.metric);
            segment.forEach((pixel, offset) => {
                const index = getLineIndex(cols, line, start + offset, horizontal);
                sortedRed[index] = pixel.r;
                sortedGreen[index] = pixel.g;
                sortedBlue[index] = pixel.b;
            });
            start = end;
        }
    }

    forEachCell(cols, rows, (x, y, index) => {
        const gray = Math.round(sortedRed[index] * 0.2126 + sortedGreen[index] * 0.7152 + sortedBlue[index] * 0.0722);
        context.fillStyle = settings.colored
            ? `rgb(${sortedRed[index]}, ${sortedGreen[index]}, ${sortedBlue[index]})`
            : `rgb(${gray}, ${gray}, ${gray})`;
        context.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
    });
}

function getLineIndex(cols: number, line: number, position: number, horizontal: boolean): number {
    return horizontal ? line * cols + position : position * cols + line;
}

function getLineTone(
    tones: Float32Array,
    cols: number,
    line: number,
    position: number,
    horizontal: boolean
): number {
    return tones[getLineIndex(cols, line, position, horizontal)];
}

function getSortMetric(r: number, g: number, b: number, comparator: EffectSettings['sortComparator']): number {
    if (comparator === 'luma') return r * 0.2126 + g * 0.7152 + b * 0.0722;
    const max = Math.max(r, g, b) / 255;
    const min = Math.min(r, g, b) / 255;
    if (comparator === 'saturation') {
        const lightness = (max + min) / 2;
        return max === min ? 0 : (max - min) / (1 - Math.abs(2 * lightness - 1));
    }
    if (max === min) return 0;
    const delta = max - min;
    let hue = max === r / 255
        ? ((g - b) / 255 / delta) % 6
        : max === g / 255
            ? (b - r) / 255 / delta + 2
            : (r - g) / 255 / delta + 4;
    hue *= 60;
    return hue < 0 ? hue + 360 : hue;
}

function drawVhs(
    context: CanvasRenderingContext2D,
    prepared: PreparedPixels,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings,
    now: number
): void {
    const time = now * 0.001 * settings.trackingSpeed;
    const bleed = Math.round(settings.colorBleed * Math.max(1, cols * 0.015));
    forEachCell(cols, rows, (x, y) => {
        const bandNoise = hash(y, Math.floor(time * 12), 3) - 0.5;
        const trackingBand = bandNoise > 0.42 ? bandNoise * settings.trackingNoise * cols * 0.08 : 0;
        const warp = Math.sin(y * 0.12 + time * 3) * settings.warpIntensity * cols * 0.025;
        const jitter = (hash(y, Math.floor(time * 24), 9) - 0.5) * settings.jitterAmount * cols * 0.04;
        const sourceX = clamp(Math.round(x + trackingBand + warp + jitter), 0, cols - 1);
        const index = y * cols + sourceX;
        const redIndex = y * cols + clamp(sourceX + bleed, 0, cols - 1);
        const blueIndex = y * cols + clamp(sourceX - bleed, 0, cols - 1);
        const r = prepared.red[redIndex];
        const g = prepared.green[index];
        const b = prepared.blue[blueIndex];
        const gray = Math.round(r * 0.2126 + g * 0.7152 + b * 0.0722);
        context.fillStyle = settings.colored ? `rgb(${r}, ${g}, ${b})` : `rgb(${gray}, ${gray}, ${gray})`;
        context.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
    });

    const lineY = Math.floor(hash(Math.floor(time * 8), rows, 4) * rows) * cellSize;
    context.fillStyle = `rgba(255,255,255,${settings.trackingNoise * 0.35})`;
    context.fillRect(0, lineY, cols * cellSize, Math.max(1, cellSize));
}

function drawGrain(
    context: CanvasRenderingContext2D,
    prepared: PreparedPixels,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings,
    now: number
): void {
    const grainScale = Math.max(1, Math.round(settings.grainSize));
    const time = Math.floor(now / 50);
    forEachCell(cols, rows, (x, y, index) => {
        const grain = (hash(Math.floor(x / grainScale), Math.floor(y / grainScale), time) - 0.5) * settings.grainIntensity * 180;
        const r = clamp(prepared.red[index] + grain, 0, 255);
        const g = clamp(prepared.green[index] + grain, 0, 255);
        const b = clamp(prepared.blue[index] + grain, 0, 255);
        const gray = Math.round(r * 0.2126 + g * 0.7152 + b * 0.0722);
        context.fillStyle = settings.colored ? `rgb(${r}, ${g}, ${b})` : `rgb(${gray}, ${gray}, ${gray})`;
        context.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
    });
}

function drawNoise(
    context: CanvasRenderingContext2D,
    prepared: PreparedPixels,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings,
    now: number
): void {
    const time = Math.floor(now / 40);
    forEachCell(cols, rows, (x, y, index) => {
        const replace = hash(x, y, time) < settings.noiseIntensity;
        let r = prepared.red[index];
        let g = prepared.green[index];
        let b = prepared.blue[index];
        if (replace) {
            if (settings.noiseColor) {
                r = hash(x, y, time + 1) * 255;
                g = hash(x, y, time + 2) * 255;
                b = hash(x, y, time + 3) * 255;
            } else {
                r = g = b = hash(x, y, time + 1) * 255;
            }
        }
        const gray = Math.round(r * 0.2126 + g * 0.7152 + b * 0.0722);
        context.fillStyle = settings.colored || settings.noiseColor
            ? `rgb(${r}, ${g}, ${b})`
            : `rgb(${gray}, ${gray}, ${gray})`;
        context.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
    });
}

function drawBasePixels(
    context: CanvasRenderingContext2D,
    prepared: PreparedPixels,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings
): void {
    forEachCell(cols, rows, (x, y, index) => {
        context.fillStyle = colorFor(prepared, index, settings);
        context.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
    });
}

function drawNoiseOverlay(
    context: CanvasRenderingContext2D,
    width: number,
    height: number,
    intensity: number,
    colored: boolean,
    now: number
): void {
    const count = Math.min(20_000, Math.floor(width * height * intensity / 30));
    const time = Math.floor(now / 40);
    for (let index = 0; index < count; index++) {
        const x = Math.floor(hash(index, time, 1) * width);
        const y = Math.floor(hash(index, time, 2) * height);
        if (colored) {
            context.fillStyle = `rgba(${hash(index, time, 3) * 255}, ${hash(index, time, 4) * 255}, ${hash(index, time, 5) * 255}, 0.35)`;
        } else {
            context.fillStyle = 'rgba(255,255,255,0.25)';
        }
        context.fillRect(x, y, 1, 1);
    }
}

function drawScanlines(
    context: CanvasRenderingContext2D,
    width: number,
    height: number,
    intensity: number
): void {
    context.fillStyle = `rgba(0,0,0,${clamp(intensity, 0, 0.9)})`;
    for (let y = 1; y < height; y += 2) {
        context.fillRect(0, y, width, 1);
    }
}

function forEachCell(
    cols: number,
    rows: number,
    callback: (x: number, y: number, index: number) => void
): void {
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            callback(x, y, y * cols + x);
        }
    }
}

function quantizeChannel(value: number, levels: number): number {
    const step = 255 / Math.max(1, levels - 1);
    return clamp(Math.round(value / step) * step, 0, 255);
}

function bayerThreshold(x: number, y: number): number {
    const matrix = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    return matrix[(y & 3) * 4 + (x & 3)] / 16;
}

function hash(x: number, y: number, seed: number): number {
    const value = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43_758.5453;
    return value - Math.floor(value);
}
