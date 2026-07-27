import { afterEach, describe, expect, it, vi } from 'vitest';
import { prefersReducedMotion } from './motion';

describe('prefersReducedMotion', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('returns false when matchMedia is unavailable', () => {
        vi.stubGlobal('window', { matchMedia: undefined });
        expect(prefersReducedMotion()).toBe(false);
    });

    it('reads the reduced-motion media query', () => {
        const matchMedia = vi.fn().mockReturnValue({ matches: true });
        vi.stubGlobal('window', { matchMedia });
        expect(prefersReducedMotion()).toBe(true);
        expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    });
});
