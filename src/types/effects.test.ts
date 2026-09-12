import { describe, expect, it } from 'vitest';
import { getCharacterSet, parseHexColor, rgbToHex, EFFECT_CATEGORIES } from './effects';

describe('parseHexColor', () => {
    it('parses 6-digit hex colors', () => {
        expect(parseHexColor('#00ff41')).toEqual({ r: 0, g: 255, b: 65 });
        expect(parseHexColor('112233')).toEqual({ r: 0x11, g: 0x22, b: 0x33 });
    });

    it('rejects invalid input', () => {
        expect(parseHexColor('#fff')).toBeNull();
        expect(parseHexColor('#0g0000')).toBeNull();
        expect(parseHexColor('12#3456')).toBeNull();
        expect(parseHexColor('not-a-color')).toBeNull();
    });
});

describe('rgbToHex', () => {
    it('round-trips channel values', () => {
        expect(rgbToHex(0, 255, 65)).toBe('#00ff41');
        expect(rgbToHex(300, -1, 16)).toBe('#ff0010');
    });
});

describe('getCharacterSet', () => {
    it('returns built-in ramps and custom fallbacks', () => {
        expect(getCharacterSet('standard').length).toBeGreaterThan(1);
        expect(getCharacterSet('blocks')).toContain('\u2588');
        expect(getCharacterSet('custom', 'abc')).toBe('abc');
        expect(getCharacterSet('custom', '')).toBe(getCharacterSet('standard'));
    });
});

describe('EFFECT_CATEGORIES', () => {
    it('lists 22 unique effects', () => {
        const ids = EFFECT_CATEGORIES.flatMap((category) => category.effects.map((effect) => effect.id));
        expect(new Set(ids).size).toBe(22);
        expect(ids).toHaveLength(22);
    });
});
