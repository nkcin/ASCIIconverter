import { describe, expect, it } from 'vitest';
import { toneToCharacterIndex, tonesToAsciiText, tonesToAsciiSvg } from './exportArt';
import { DEFAULT_SETTINGS } from '../types/effects';

describe('toneToCharacterIndex', () => {
    it('maps extremes to first and last charset indices', () => {
        const length = 10;
        expect(toneToCharacterIndex(0, length)).toBe(0);
        expect(toneToCharacterIndex(1, length)).toBe(length - 1);
    });

    it('clamps out-of-range tones', () => {
        expect(toneToCharacterIndex(-1, 5)).toBe(0);
        expect(toneToCharacterIndex(2, 5)).toBe(4);
    });

    it('handles single-character sets safely', () => {
        expect(toneToCharacterIndex(0.5, 1)).toBe(0);
        expect(toneToCharacterIndex(0.5, 0)).toBe(0);
    });
});

describe('tonesToAsciiText', () => {
    it('builds a grid using the renderer mapping', () => {
        const charset = ' .#';
        // tones: 0 -> ' ', 0.5 -> '.', 1 -> '#', 0 -> ' '
        const tones = new Float32Array([0, 0.5, 1, 0]);
        const text = tonesToAsciiText(tones, 2, 2, charset);
        expect(text).toBe(' .\n#');
    });

    it('allows an all-space result after trim (valid blank export)', () => {
        const charset = ' .#';
        const tones = new Float32Array([0, 0]);
        // Empty string is intentional — callers must not treat it as sampling failure.
        expect(tonesToAsciiText(tones, 2, 1, charset)).toBe('');
    });
});

describe('tonesToAsciiSvg', () => {
    it('emits a vector SVG document with text nodes', () => {
        const tones = new Float32Array([1]);
        const red = new Uint8ClampedArray([10]);
        const green = new Uint8ClampedArray([20]);
        const blue = new Uint8ClampedArray([30]);
        const svg = tonesToAsciiSvg(tones, red, green, blue, 1, 1, 8, {
            ...DEFAULT_SETTINGS,
            characterSet: 'standard',
            colored: false,
            fgColor: '#00ff00',
            bgColor: '#000000',
        });
        expect(svg).toContain('<svg');
        expect(svg).toContain('<text');
        expect(svg).toContain('fill="rgb(0,255,0)"');
    });

    it('escapes custom characters that are special in XML', () => {
        const tones = new Float32Array([0, 1]);
        const channels = new Uint8ClampedArray([255, 255]);
        const svg = tonesToAsciiSvg(tones, channels, channels, channels, 2, 1, 8, {
            ...DEFAULT_SETTINGS,
            characterSet: 'custom',
            customCharacters: '<&',
        });

        expect(svg).toContain('>&lt;</text>');
        expect(svg).toContain('>&amp;</text>');
        expect(svg).not.toContain('><</text>');
        expect(svg).not.toContain('>&</text>');
    });
});
