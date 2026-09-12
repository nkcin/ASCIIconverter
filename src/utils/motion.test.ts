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

    it('supports legacy MediaQueryList listeners and tracks changes', async () => {
        let listener: ((event: { matches: boolean }) => void) | undefined;
        const addListener = vi.fn((nextListener: (event: { matches: boolean }) => void) => {
            listener = nextListener;
        });
        const matchMedia = vi.fn().mockReturnValue({
            matches: true,
            addListener,
        });
        vi.stubGlobal('window', { matchMedia });
        vi.resetModules();

        const motion = await import('./motion');
        expect(motion.prefersReducedMotion()).toBe(true);
        expect(addListener).toHaveBeenCalledOnce();

        listener?.({ matches: false });
        expect(motion.prefersReducedMotion()).toBe(false);
    });
});
