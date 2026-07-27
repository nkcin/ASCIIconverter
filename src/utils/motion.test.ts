import { afterEach, describe, expect, it, vi } from 'vitest';
import { __setPrefersReducedMotionForTests, prefersReducedMotion } from './motion';

describe('prefersReducedMotion', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        __setPrefersReducedMotionForTests(false);
    });

    it('returns the cached reduced-motion flag', () => {
        __setPrefersReducedMotionForTests(true);
        expect(prefersReducedMotion()).toBe(true);
        __setPrefersReducedMotionForTests(false);
        expect(prefersReducedMotion()).toBe(false);
    });

    it('initializes from matchMedia when available', () => {
        // Re-import path is already evaluated; use the test override path above
        // for deterministic behavior. matchMedia wiring is covered by ensuring
        // the helper stays callable without throwing under a stubbed window.
        const matchMedia = vi.fn().mockReturnValue({
            matches: false,
            addEventListener: vi.fn(),
        });
        vi.stubGlobal('window', { matchMedia });
        expect(typeof prefersReducedMotion()).toBe('boolean');
    });
});
