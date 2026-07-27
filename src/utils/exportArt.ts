import { EffectSettings, getCharacterSet, parseHexColor } from '../types/effects';

export type ExportSource = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;

const MAX_EXPORT_CELLS = 120_000;

interface ExportGrid {
    cellSize: number;
    cols: number;
    rows: number;
}

/**
 * Map a 0–1 tone to a charset index (same formula as the Canvas2D renderer).
 */
export function toneToCharacterIndex(tone: number, charsetLength: number): number {
    if (charsetLength <= 1) return 0;
    const clamped = Math.max(0, Math.min(1, tone));
    return Math.min(charsetLength - 1, Math.floor(clamped * (charsetLength - 1)));
}

/**
 * Build plain-text ASCII art from precomputed luma samples.
 */
export function tonesToAsciiText(
    tones: Float32Array,
    cols: number,
    rows: number,
    charset: string
): string {
    const safeCharset = charset.length > 0 ? charset : ' ';
    const lines: string[] = [];

    for (let y = 0; y < rows; y++) {
        let line = '';
        for (let x = 0; x < cols; x++) {
            const index = y * cols + x;
            const characterIndex = toneToCharacterIndex(tones[index] ?? 0, safeCharset.length);
            line += safeCharset[characterIndex] ?? ' ';
        }
        lines.push(line.trimEnd());
    }

    return lines.join('\n');
}

/**
 * Build a true vector SVG of monospaced characters from precomputed samples.
 */
export function tonesToAsciiSvg(
    tones: Float32Array,
    red: Uint8ClampedArray,
    green: Uint8ClampedArray,
    blue: Uint8ClampedArray,
    cols: number,
    rows: number,
    cellSize: number,
    settings: EffectSettings
): string {
    const charset = getCharacterSet(settings.characterSet, settings.customCharacters);
    const safeCharset = charset.length > 0 ? charset : ' ';
    const fontSize = Math.max(1, cellSize * settings.spacing);
    const width = cols * cellSize;
    const height = rows * cellSize;
    const bg = parseHexColor(settings.bgColor) ?? { r: 10, g: 10, b: 10 };
    const fg = parseHexColor(settings.fgColor) ?? { r: 0, g: 255, b: 0 };
    const bgOpacity = Math.max(0, Math.min(1, settings.backgroundOpacity));

    const parts: string[] = [
        `<?xml version="1.0" encoding="UTF-8"?>`,
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
        `<rect width="100%" height="100%" fill="rgb(${bg.r},${bg.g},${bg.b})" fill-opacity="${bgOpacity}"/>`,
        `<g font-family="IBM Plex Mono, ui-monospace, monospace" font-size="${fontSize}" text-anchor="middle" dominant-baseline="central">`,
    ];

    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const index = y * cols + x;
            const characterIndex = toneToCharacterIndex(tones[index] ?? 0, safeCharset.length);
            const character = safeCharset[characterIndex] ?? ' ';
            if (character === ' ') continue;

            const cx = x * cellSize + cellSize / 2;
            const cy = y * cellSize + cellSize / 2;
            let fill: string;
            if (settings.colored) {
                fill = `rgb(${red[index]},${green[index]},${blue[index]})`;
            } else {
                fill = `rgb(${fg.r},${fg.g},${fg.b})`;
            }
            const escaped = escapeXml(character);
            parts.push(`<text x="${cx}" y="${cy}" fill="${fill}">${escaped}</text>`);
        }
    }

    parts.push('</g></svg>');
    return parts.join('');
}

/**
 * Sample a live source into a grid and emit plain-text ASCII using the same
 * brightness/contrast/invert path as the on-screen renderer.
 *
 * Returns `null` only when sampling fails (no dimensions / no 2D context).
 * An empty string is a valid export (e.g. an all-dark frame that maps only
 * to spaces after line trimming).
 */
export function generateAsciiTextFromSource(source: ExportSource, settings: EffectSettings): string | null {
    const sampled = sampleSource(source, settings);
    if (!sampled) return null;
    return tonesToAsciiText(sampled.tones, sampled.cols, sampled.rows, sampled.charset);
}

/**
 * Sample a live source into a grid and emit a vector SVG of ASCII characters.
 * Returns `null` only when sampling fails; a background-only SVG is still valid.
 */
export function generateAsciiSvgFromSource(source: ExportSource, settings: EffectSettings): string | null {
    const sampled = sampleSource(source, settings);
    if (!sampled) return null;
    return tonesToAsciiSvg(
        sampled.tones,
        sampled.red,
        sampled.green,
        sampled.blue,
        sampled.cols,
        sampled.rows,
        sampled.cellSize,
        settings
    );
}

/**
 * Wrap a raster canvas as an SVG document (fallback when vector ASCII is unavailable).
 */
export function canvasToSvgDocument(canvas: HTMLCanvasElement): string {
    const pngData = canvas.toDataURL('image/png');
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}">`,
        `<image href="${pngData}" width="${canvas.width}" height="${canvas.height}" />`,
        '</svg>',
    ].join('\n');
}

interface SampledSource {
    tones: Float32Array;
    red: Uint8ClampedArray;
    green: Uint8ClampedArray;
    blue: Uint8ClampedArray;
    cols: number;
    rows: number;
    cellSize: number;
    charset: string;
}

function sampleSource(source: ExportSource, settings: EffectSettings): SampledSource | null {
    const dimensions = getSourceDimensions(source);
    if (!dimensions.width || !dimensions.height) return null;

    const grid = getExportGrid(dimensions.width, dimensions.height, settings.cellSize);
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = grid.cols;
    sampleCanvas.height = grid.rows;
    const context = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;

    context.drawImage(source, 0, 0, grid.cols, grid.rows);
    const pixels = context.getImageData(0, 0, grid.cols, grid.rows).data;
    const prepared = prepareExportPixels(pixels, grid.cols, grid.rows, settings, settings.invert);
    const charset = getCharacterSet(settings.characterSet, settings.customCharacters);

    return {
        tones: prepared.tones,
        red: prepared.red,
        green: prepared.green,
        blue: prepared.blue,
        cols: grid.cols,
        rows: grid.rows,
        cellSize: grid.cellSize,
        charset,
    };
}

function getSourceDimensions(source: ExportSource): { width: number; height: number } {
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

function getExportGrid(width: number, height: number, requestedCellSize: number): ExportGrid {
    let cellSize = Math.max(1, Math.floor(requestedCellSize));
    let cols = Math.max(1, Math.floor(width / cellSize));
    let rows = Math.max(1, Math.floor(height / cellSize));
    const totalCells = cols * rows;

    if (totalCells > MAX_EXPORT_CELLS) {
        const scale = Math.sqrt(totalCells / MAX_EXPORT_CELLS);
        cellSize = Math.max(cellSize, Math.ceil(cellSize * scale));
        cols = Math.max(1, Math.floor(width / cellSize));
        rows = Math.max(1, Math.floor(height / cellSize));
    }

    return { cellSize, cols, rows };
}

function prepareExportPixels(
    pixels: Uint8ClampedArray,
    cols: number,
    rows: number,
    settings: EffectSettings,
    forceInvert: boolean
): { tones: Float32Array; red: Uint8ClampedArray; green: Uint8ClampedArray; blue: Uint8ClampedArray } {
    const totalCells = cols * rows;
    const tones = new Float32Array(totalCells);
    const red = new Uint8ClampedArray(totalCells);
    const green = new Uint8ClampedArray(totalCells);
    const blue = new Uint8ClampedArray(totalCells);
    const contrast = (settings.contrast + 100) / 100;
    const brightness = settings.brightness / 100;

    const adjust = (value: number) => {
        const adjusted = ((value / 255 - 0.5) * contrast + 0.5 + brightness) * 255;
        const clamped = Math.max(0, Math.min(255, adjusted));
        return forceInvert ? 255 - clamped : clamped;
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

function escapeXml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}
