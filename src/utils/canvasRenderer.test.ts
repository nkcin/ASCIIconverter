import { afterEach, describe, expect, it } from 'vitest';
import { __setPrefersReducedMotionForTests } from './motion';
import { isAnimatedEffect } from './canvasRenderer';

describe('isAnimatedEffect', () => {
    afterEach(() => {
        __setPrefersReducedMotionForTests(false);
    });

    it('only marks time-based effects as continuously animated', () => {
        __setPrefersReducedMotionForTests(false);

        expect(isAnimatedEffect('matrix-rain')).toBe(true);
        expect(isAnimatedEffect('vhs-glitch')).toBe(true);
        expect(isAnimatedEffect('grain')).toBe(true);
        expect(isAnimatedEffect('noise')).toBe(true);
        expect(isAnimatedEffect('ascii')).toBe(false);
        expect(isAnimatedEffect('scanlines')).toBe(false);
    });

    it('freezes animated effects when reduced motion is requested', () => {
        __setPrefersReducedMotionForTests(true);

        expect(isAnimatedEffect('matrix-rain')).toBe(false);
        expect(isAnimatedEffect('noise')).toBe(false);
    });
});
