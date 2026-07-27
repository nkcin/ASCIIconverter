/**
 * Whether the user has requested reduced motion.
 * Animated effects should freeze to a single frame when this is true.
 * Video / webcam playback is left alone (user-controlled media).
 */
export function prefersReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return false;
    }
    try {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
        return false;
    }
}
